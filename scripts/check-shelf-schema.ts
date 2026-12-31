/**
 * Checks that the constraints and cascades of products, product_ingredients
 * and routine_items behave as designed, on a real Postgres:
 *
 *   pnpm db:check-shelf-schema
 *
 * Runs only against a local database. Everything it writes happens in one
 * transaction that always ends in ROLLBACK (identity sequences still advance,
 * which leaves harmless gaps in ingredient ids). There are no tests against
 * Postgres in CI yet; until then this script is how the schema is verified.
 */
import "@/lib/env/load";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { DatabaseError, type PoolClient } from "pg";

import { db } from "@/lib/db";
import type { IngredientId, UserId } from "@/lib/db/ids";
import * as schema from "@/lib/db/schema";
import {
  ingredients,
  productIngredients,
  products,
  routineItems,
  users,
} from "@/lib/db/schema";
import { env } from "@/lib/env";
import { deleteOwnedProduct } from "@/lib/products/delete";
// Renamed: this script already has an insertProduct helper for bare products.
import { insertProduct as insertProductWithIngredients } from "@/lib/products/save";
import type { TimeOfDay } from "@/lib/routine/time-of-day";

import { assertLocalDatabaseUrl } from "./local-database";

// SQLSTATE codes, https://www.postgresql.org/docs/current/errcodes-appendix.html
const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";
const RESTRICT_VIOLATION = "23001";

const VALID_HASH = "a".repeat(64);
const PREFIX = "check-shelf-";

type Connection = NodePgDatabase<typeof schema>;

interface ScenarioResult {
  name: string;
  expected: string;
  actual: string;
  ok: boolean;
}

async function main(): Promise<void> {
  // Before the first query: the pool connects lazily.
  assertLocalDatabaseUrl(env.DATABASE_URL);

  const client = await db.$client.connect();
  try {
    // Counts what Drizzle sends; scenario 19 asserts its query is a single one.
    // Savepoints go through client.query directly, so they are not counted.
    const queryCounter = { count: 0 };
    const conn = drizzle({
      client,
      schema,
      logger: {
        logQuery: () => {
          queryCounter.count += 1;
        },
      },
    });

    let results: ScenarioResult[];
    await conn.execute(sql`begin`);
    try {
      results = await runScenarios(client, conn, queryCounter);
    } finally {
      await conn.execute(sql`rollback`);
    }

    printResults(results);
    if (results.some((result) => !result.ok)) {
      process.exitCode = 1;
    }
  } finally {
    client.release();
  }
}

async function runScenarios(
  client: PoolClient,
  conn: Connection,
  queryCounter: { count: number },
): Promise<ScenarioResult[]> {
  const results: ScenarioResult[] = [];

  // DB: a savepoint is a mark inside a transaction. After an error Postgres
  // refuses every further statement in the transaction ("current transaction
  // is aborted") until ROLLBACK; ROLLBACK TO SAVEPOINT undoes only the work
  // since the mark and makes the transaction usable again, so one failing
  // scenario does not break the rest.
  async function expectViolation(
    name: string,
    sqlState: string | readonly string[],
    constraint: string,
    run: () => Promise<unknown>,
  ): Promise<void> {
    const sqlStates = typeof sqlState === "string" ? [sqlState] : sqlState;
    const expected = `${sqlStates.join(" or ")} ${constraint}`;
    await client.query("savepoint scenario");
    let actual = "no error";
    try {
      await run();
    } catch (error) {
      actual = describeError(error);
    } finally {
      // A negative scenario never keeps its changes, even if it wrongly passed.
      await client.query("rollback to savepoint scenario");
    }
    const ok = sqlStates.some((code) => actual === `${code} ${constraint}`);
    results.push({ name, expected, actual, ok });
  }

  // Positive scenarios keep their changes (RELEASE): later scenarios build on
  // them. On an error only this scenario is undone and marked FAIL.
  async function expectSuccess(
    name: string,
    expected: string,
    run: () => Promise<string>,
  ): Promise<void> {
    await client.query("savepoint scenario");
    let actual: string;
    try {
      actual = await run();
      await client.query("release savepoint scenario");
    } catch (error) {
      actual = describeError(error);
      await client.query("rollback to savepoint scenario");
    }
    results.push({ name, expected, actual, ok: actual === expected });
  }

  // Test data, independent of the seed.
  const insertUser = (name: string) =>
    returnedRow(
      conn
        .insert(users)
        .values({ name: PREFIX + name, email: `${PREFIX}${name}@example.test` })
        .returning({ id: users.id }),
    );
  const insertIngredient = (name: string) =>
    returnedRow(
      conn
        .insert(ingredients)
        .values({
          slug: PREFIX + name.toLowerCase(),
          inciName: PREFIX + name,
          description: `${PREFIX}description`,
        })
        .returning({ id: ingredients.id }),
    );
  const insertShelfProduct = (userId: UserId, name: string) =>
    returnedRow(
      conn
        .insert(products)
        .values({ userId, name: PREFIX + name, ingredientsHash: VALID_HASH })
        .returning({ id: products.id }),
    );

  const userA = await insertUser("a");
  const userB = await insertUser("b");
  const water = await insertIngredient("Water");
  const glycerin = await insertIngredient("Glycerin");
  const productA1 = await insertShelfProduct(userA.id, "A1");
  const productA2 = await insertShelfProduct(userA.id, "A2");
  const productB1 = await insertShelfProduct(userB.id, "B1");
  await conn.insert(productIngredients).values([
    {
      productId: productA2.id,
      position: 1,
      label: "Glycerin",
      ingredientId: glycerin.id,
    },
    {
      productId: productB1.id,
      position: 1,
      label: "Glycerin",
      ingredientId: glycerin.id,
    },
  ]);

  const insertProduct = (values: { name: string; brand?: string | null }) =>
    conn.insert(products).values({
      userId: userA.id,
      ingredientsHash: VALID_HASH,
      ...values,
    });

  // Negative scenarios: each must fail with this SQLSTATE and constraint.
  await expectViolation(
    "1. empty product name",
    CHECK_VIOLATION,
    "products_name_trimmed",
    () => insertProduct({ name: "" }),
  );
  await expectViolation(
    "2. product name with edge space",
    CHECK_VIOLATION,
    "products_name_trimmed",
    () => insertProduct({ name: " Serum" }),
  );
  await expectViolation(
    "3. brand of spaces only",
    CHECK_VIOLATION,
    "products_brand_trimmed",
    () => insertProduct({ name: "Serum", brand: "  " }),
  );
  await expectViolation(
    "4a. hash 'abc'",
    CHECK_VIOLATION,
    "products_ingredients_hash_format",
    () =>
      conn
        .insert(products)
        .values({ userId: userA.id, name: "Serum", ingredientsHash: "abc" }),
  );
  await expectViolation(
    "4b. hash in upper case",
    CHECK_VIOLATION,
    "products_ingredients_hash_format",
    () =>
      conn.insert(products).values({
        userId: userA.id,
        name: "Serum",
        ingredientsHash: "A".repeat(64),
      }),
  );
  await expectViolation(
    "5. ingredient position 0",
    CHECK_VIOLATION,
    "product_ingredients_position_positive",
    () =>
      conn
        .insert(productIngredients)
        .values({ productId: productA1.id, position: 0, label: "Aqua" }),
  );
  await expectViolation(
    "6. ingredient label ' Aqua'",
    CHECK_VIOLATION,
    "product_ingredients_label_trimmed",
    () =>
      conn
        .insert(productIngredients)
        .values({ productId: productA1.id, position: 1, label: " Aqua" }),
  );
  await expectViolation(
    "7. same position twice in a composition",
    UNIQUE_VIOLATION,
    "product_ingredients_product_id_position_pk",
    // B1 already has position 1.
    () =>
      conn
        .insert(productIngredients)
        .values({ productId: productB1.id, position: 1, label: "Water" }),
  );
  await expectViolation(
    "8. someone else's product in a routine",
    FOREIGN_KEY_VIOLATION,
    "routine_items_product_fk",
    () =>
      conn.insert(routineItems).values({
        userId: userA.id,
        productId: productB1.id,
        timeOfDay: "am",
        position: 1,
      }),
  );
  await expectViolation(
    "9. same product twice in PM",
    UNIQUE_VIOLATION,
    "routine_items_product_id_time_of_day_pk",
    async () => {
      await conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "pm",
        position: 1,
      });
      await conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "pm",
        position: 2,
      });
    },
  );
  await expectViolation(
    "10. time of day 'noon'",
    CHECK_VIOLATION,
    "routine_items_time_of_day_valid",
    () =>
      conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA1.id,
        // Bypasses the type on purpose: this checks the database, not TypeScript.
        timeOfDay: "noon" as TimeOfDay,
        position: 1,
      }),
  );
  await expectViolation(
    "11. routine step position 0",
    CHECK_VIOLATION,
    "routine_items_position_positive",
    () =>
      conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "am",
        position: 0,
      }),
  );
  await expectViolation(
    "12. two PM steps with one position",
    UNIQUE_VIOLATION,
    "routine_items_slot_position_unique",
    async () => {
      await conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "pm",
        position: 1,
      });
      await conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA2.id,
        timeOfDay: "pm",
        position: 1,
      });
    },
  );
  await expectViolation(
    "13a. delete an ingredient in use",
    // The code depends on the Postgres version: up to 17 ON DELETE RESTRICT is
    // reported as foreign_key_violation (23503), from 18 as restrict_violation
    // (23001). Both are accepted so an upgrade, local or on Neon, does not
    // break the check; 13b below tells RESTRICT from NO ACTION instead.
    [FOREIGN_KEY_VIOLATION, RESTRICT_VIOLATION],
    "product_ingredients_ingredient_id_ingredients_id_fk",
    () => conn.delete(ingredients).where(eq(ingredients.id, glycerin.id)),
  );
  await expectSuccess(
    "13b. ingredient FK delete rule",
    "confdeltype r (RESTRICT)",
    async () => {
      // Up to Postgres 17 the error above is the same for NO ACTION, the
      // default, so only the catalog shows that onDelete: "restrict" is in
      // place. conname is unique per table, not per schema: hence conrelid.
      const { rows } = await conn.execute<{ confdeltype: string }>(sql`
        select confdeltype
        from pg_catalog.pg_constraint
        where conname = 'product_ingredients_ingredient_id_ingredients_id_fk'
          and conrelid = 'public.product_ingredients'::regclass
      `);
      const deleteRule = rows[0]?.confdeltype ?? "(constraint not found)";
      return `confdeltype ${deleteRule}${deleteRule === "r" ? " (RESTRICT)" : ""}`;
    },
  );

  // Positive scenarios, in order: each builds on the previous ones.
  await expectSuccess("14. brand null", "inserted, brand null", async () => {
    const row = await returnedRow(
      conn
        .insert(products)
        .values({
          userId: userB.id,
          name: `${PREFIX}B2`,
          brand: null,
          ingredientsHash: VALID_HASH,
        })
        .returning({ brand: products.brand }),
    );
    return `inserted, brand ${String(row.brand)}`;
  });
  await expectSuccess(
    "15. ingredient without data",
    "inserted, ingredient_id null",
    async () => {
      // Position 3 before 1 and 2, so scenario 19 really checks the order.
      const row = await returnedRow(
        conn
          .insert(productIngredients)
          .values({
            productId: productA1.id,
            position: 3,
            label: "Unobtainium",
            ingredientId: null,
          })
          .returning({ ingredientId: productIngredients.ingredientId }),
      );
      return `inserted, ingredient_id ${String(row.ingredientId)}`;
    },
  );
  await expectSuccess(
    "16. two labels, one ingredient",
    "Aqua, Water → same ingredient",
    async () => {
      const rows = await conn
        .insert(productIngredients)
        .values([
          {
            productId: productA1.id,
            position: 1,
            label: "Aqua",
            ingredientId: water.id,
          },
          {
            productId: productA1.id,
            position: 2,
            label: "Water",
            ingredientId: water.id,
          },
        ])
        .returning({
          label: productIngredients.label,
          ingredientId: productIngredients.ingredientId,
        });
      const sameIngredient = rows.every((row) => row.ingredientId === water.id);
      return `${rows.map((row) => row.label).join(", ")} → ${sameIngredient ? "same ingredient" : "different ingredients"}`;
    },
  );
  await expectSuccess("17. A1 in AM and PM", "am@1, pm@1", async () => {
    await conn.insert(routineItems).values([
      {
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "am",
        position: 1,
      },
      {
        userId: userA.id,
        productId: productA1.id,
        timeOfDay: "pm",
        position: 1,
      },
    ]);
    const rows = await conn
      .select({
        timeOfDay: routineItems.timeOfDay,
        position: routineItems.position,
      })
      .from(routineItems)
      .where(eq(routineItems.productId, productA1.id))
      .orderBy(asc(routineItems.timeOfDay));
    return rows.map((row) => `${row.timeOfDay}@${row.position}`).join(", ");
  });
  await expectSuccess(
    "18. swap two PM steps in one UPDATE",
    "A2@1, A1@2",
    async () => {
      await conn.insert(routineItems).values({
        userId: userA.id,
        productId: productA2.id,
        timeOfDay: "pm",
        position: 2,
      });
      // DB: with a plain UNIQUE this fails halfway through: after the first
      // row both steps are at position 2. The DEFERRABLE constraint is checked
      // once the whole statement is done, when the positions are 1 and 2 again.
      await conn
        .update(routineItems)
        .set({
          position: sql`case ${routineItems.position} when 1 then 2 else 1 end`,
        })
        .where(
          and(
            eq(routineItems.userId, userA.id),
            eq(routineItems.timeOfDay, "pm"),
            inArray(routineItems.position, [1, 2]),
          ),
        );
      return describeRoutineSlot(conn, userA.id, "pm");
    },
  );
  await expectSuccess(
    "19. shelf with composition in one query",
    "1 query; A1 positions 1,2,3; position 3 ingredient null",
    async () => {
      queryCounter.count = 0;
      const shelf = await conn.query.products.findMany({
        where: eq(products.userId, userA.id),
        with: {
          ingredients: {
            orderBy: asc(productIngredients.position),
            with: { ingredient: true },
          },
        },
      });
      const queries = queryCounter.count;

      const a1 = shelf.find((product) => product.id === productA1.id);
      if (a1 === undefined) {
        return "A1 not loaded";
      }
      const positions = a1.ingredients.map((row) => row.position).join(",");
      const third = a1.ingredients.find((row) => row.position === 3);
      return `${queries} ${queries === 1 ? "query" : "queries"}; A1 positions ${positions}; position 3 ingredient ${String(third?.ingredient)}`;
    },
  );

  // Deletes run last: scenarios 1–19 need the data.
  await expectSuccess(
    "20. delete A2, which is in the routine",
    "A2: 0 ingredients, 0 steps; A1: 3 ingredients; PM: A1@2",
    async () => {
      await conn.delete(products).where(eq(products.id, productA2.id));
      const a2Ingredients = await conn.$count(
        productIngredients,
        eq(productIngredients.productId, productA2.id),
      );
      const a2Steps = await conn.$count(
        routineItems,
        eq(routineItems.productId, productA2.id),
      );
      const a1Ingredients = await conn.$count(
        productIngredients,
        eq(productIngredients.productId, productA1.id),
      );
      // A gap at position 1 is left behind; reading in step order still works.
      const pm = await describeRoutineSlot(conn, userA.id, "pm");
      return `A2: ${a2Ingredients} ingredients, ${a2Steps} steps; A1: ${a1Ingredients} ingredients; PM: ${pm}`;
    },
  );
  await expectSuccess(
    "21. delete user A",
    "A: 0 products, 0 ingredients, 0 steps; B1: 1 product, 1 ingredient",
    async () => {
      await conn.delete(users).where(eq(users.id, userA.id));
      const aProducts = await conn.$count(
        products,
        eq(products.userId, userA.id),
      );
      const aIngredients = await conn.$count(
        productIngredients,
        eq(productIngredients.productId, productA1.id),
      );
      const aSteps = await conn.$count(
        routineItems,
        eq(routineItems.userId, userA.id),
      );
      const b1Products = await conn.$count(
        products,
        eq(products.id, productB1.id),
      );
      const b1Ingredients = await conn.$count(
        productIngredients,
        eq(productIngredients.productId, productB1.id),
      );
      return `A: ${aProducts} products, ${aIngredients} ingredients, ${aSteps} steps; B1: ${b1Products} product, ${b1Ingredients} ingredient`;
    },
  );

  // The save query of lib/products/save.ts. Called directly, never through
  // createProduct: its db.transaction() would send a real COMMIT on this
  // connection and make everything above permanent. User B is never deleted,
  // and B1 is looked up by id, so these products change no result above.
  await expectSuccess(
    "22. save a composition in one INSERT",
    'positions 1,2,3; Aqua→water | Parfum "Rose, Oud"→null | Glycerin→glycerin',
    async () => {
      const productId = await insertProductWithIngredients(conn, {
        userId: userB.id,
        name: `${PREFIX}B3`,
        brand: null,
        ingredientsHash: VALID_HASH,
        // A comma and quotes: the labels travel as one Postgres array literal,
        // so they must survive its escaping.
        ingredients: [
          { label: "Aqua", ingredientId: water.id },
          { label: 'Parfum "Rose, Oud"', ingredientId: null },
          { label: "Glycerin", ingredientId: glycerin.id },
        ],
      });
      const rows = await conn
        .select({
          position: productIngredients.position,
          label: productIngredients.label,
          ingredientId: productIngredients.ingredientId,
        })
        .from(productIngredients)
        .where(eq(productIngredients.productId, productId))
        .orderBy(asc(productIngredients.position));
      const ingredientName = (id: IngredientId | null) =>
        id === null
          ? "null"
          : id === water.id
            ? "water"
            : id === glycerin.id
              ? "glycerin"
              : `id ${id}`;
      const positions = rows.map((row) => row.position).join(",");
      const composition = rows
        .map((row) => `${row.label}→${ingredientName(row.ingredientId)}`)
        .join(" | ");
      return `positions ${positions}; ${composition}`;
    },
  );
  await expectViolation(
    "23. save with an ingredient id that doesn't exist",
    FOREIGN_KEY_VIOLATION,
    "product_ingredients_ingredient_id_ingredients_id_fk",
    () =>
      insertProductWithIngredients(conn, {
        userId: userB.id,
        name: `${PREFIX}B4`,
        brand: null,
        ingredientsHash: VALID_HASH,
        // The largest integer: identity ids never get there.
        ingredients: [
          { label: "Aqua", ingredientId: 2_147_483_647 as IngredientId },
        ],
      }),
  );

  // The delete query of lib/products/delete.ts. User A is gone (scenario 21),
  // so a new user C owns the product; B plays the stranger.
  const userC = await insertUser("c");
  const productC1 = await insertProductWithIngredients(conn, {
    userId: userC.id,
    name: `${PREFIX}C1`,
    brand: null,
    ingredientsHash: VALID_HASH,
    ingredients: [
      { label: "Aqua", ingredientId: water.id },
      { label: "Glycerin", ingredientId: glycerin.id },
    ],
  });
  const describeC1 = async () => {
    const product = await conn.$count(products, eq(products.id, productC1));
    const rows = await conn.$count(
      productIngredients,
      eq(productIngredients.productId, productC1),
    );
    return `C1: ${product} product, ${rows} ingredients`;
  };

  await expectSuccess(
    "24. delete someone else's product",
    "false; C1: 1 product, 2 ingredients",
    async () => {
      const deleted = await deleteOwnedProduct(conn, userB.id, productC1);
      return `${String(deleted)}; ${await describeC1()}`;
    },
  );
  await expectSuccess(
    "25. delete own product",
    "true; C1: 0 product, 0 ingredients",
    async () => {
      const deleted = await deleteOwnedProduct(conn, userC.id, productC1);
      return `${String(deleted)}; ${await describeC1()}`;
    },
  );
  await expectSuccess("26. delete the same product again", "false", async () =>
    String(await deleteOwnedProduct(conn, userC.id, productC1)),
  );

  return results;
}

/** One slot of a user's routine in step order, e.g. "A2@1, A1@2". */
async function describeRoutineSlot(
  conn: Connection,
  userId: UserId,
  timeOfDay: TimeOfDay,
): Promise<string> {
  const rows = await conn
    .select({ name: products.name, position: routineItems.position })
    .from(routineItems)
    .innerJoin(products, eq(products.id, routineItems.productId))
    .where(
      and(
        eq(routineItems.userId, userId),
        eq(routineItems.timeOfDay, timeOfDay),
      ),
    )
    .orderBy(asc(routineItems.position));
  return rows
    .map((row) => `${row.name.slice(PREFIX.length)}@${row.position}`)
    .join(", ");
}

/** The single row an INSERT … RETURNING gave back. */
async function returnedRow<Row>(query: PromiseLike<Row[]>): Promise<Row> {
  const [row] = await query;
  if (row === undefined) {
    throw new Error("INSERT … RETURNING returned no row.");
  }
  return row;
}

/**
 * "SQLSTATE constraint" of a Postgres error. Drizzle 0.45 wraps the driver's
 * error in DrizzleQueryError and keeps the original in `cause`.
 */
function describeError(error: unknown): string {
  const source = error instanceof Error && error.cause ? error.cause : error;
  if (source instanceof DatabaseError) {
    return `${source.code ?? "?"} ${source.constraint ?? "(no constraint)"}`;
  }
  return `unexpected: ${source instanceof Error ? source.message : String(source)}`;
}

function printResults(results: ScenarioResult[]): void {
  const header = ["scenario", "expected", "actual", "result"];
  const rows = results.map((result) => [
    result.name,
    result.expected,
    result.actual,
    result.ok ? "ok" : "FAIL",
  ]);
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => row[column]?.length ?? 0)),
  );
  const format = (row: string[]) =>
    row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(" · ");

  console.log(format(header));
  console.log(widths.map((width) => "-".repeat(width)).join("-·-"));
  rows.forEach((row) => console.log(format(row)));

  const failed = results.filter((result) => !result.ok).length;
  console.log(
    `\n${results.length - failed} of ${results.length} scenarios ok${failed ? `, ${failed} FAIL` : ""}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("check-shelf-schema failed:", error);
    process.exitCode = 1;
  })
  // The pool keeps the process alive until it is closed.
  .finally(() => db.$client.end());
