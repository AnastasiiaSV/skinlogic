CREATE TABLE "product_ingredients" (
	"product_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"label" text NOT NULL,
	"ingredient_id" integer,
	CONSTRAINT "product_ingredients_product_id_position_pk" PRIMARY KEY("product_id","position"),
	CONSTRAINT "product_ingredients_position_positive" CHECK ("product_ingredients"."position" > 0),
	CONSTRAINT "product_ingredients_label_trimmed" CHECK ("product_ingredients"."label" = btrim("product_ingredients"."label") and "product_ingredients"."label" <> '')
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"ingredients_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "products_name_trimmed" CHECK ("products"."name" = btrim("products"."name") and "products"."name" <> ''),
	CONSTRAINT "products_brand_trimmed" CHECK ("products"."brand" is null or ("products"."brand" = btrim("products"."brand") and "products"."brand" <> '')),
	CONSTRAINT "products_ingredients_hash_format" CHECK ("products"."ingredients_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "routine_items" (
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"time_of_day" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "routine_items_product_id_time_of_day_pk" PRIMARY KEY("product_id","time_of_day"),
	CONSTRAINT "routine_items_time_of_day_valid" CHECK ("routine_items"."time_of_day" in ('am', 'pm')),
	CONSTRAINT "routine_items_position_positive" CHECK ("routine_items"."position" > 0)
);
--> statement-breakpoint
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_items" ADD CONSTRAINT "routine_items_product_fk" FOREIGN KEY ("user_id","product_id") REFERENCES "public"."products"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_ingredients_ingredient_id_idx" ON "product_ingredients" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "products_user_id_created_at_idx" ON "products" USING btree ("user_id","created_at" DESC NULLS FIRST);