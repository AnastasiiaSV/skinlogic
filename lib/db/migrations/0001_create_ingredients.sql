CREATE TABLE "active_classes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "active_classes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	CONSTRAINT "active_classes_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "ingredient_aliases" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingredient_aliases_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ingredient_id" integer NOT NULL,
	"alias" text NOT NULL,
	CONSTRAINT "ingredient_aliases_alias_unique" UNIQUE("alias"),
	CONSTRAINT "ingredient_aliases_alias_normalized" CHECK ("ingredient_aliases"."alias" = lower(btrim("ingredient_aliases"."alias")))
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingredients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"inci_name" text NOT NULL,
	"common_name" text,
	"description" text NOT NULL,
	"functions" text[] DEFAULT '{}' NOT NULL,
	"active_class_id" integer,
	"is_fragrance" boolean DEFAULT false NOT NULL,
	"is_potential_irritant" boolean DEFAULT false NOT NULL,
	"cosing_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredients_slug_unique" UNIQUE("slug"),
	CONSTRAINT "ingredients_inci_name_trimmed" CHECK ("ingredients"."inci_name" = btrim("ingredients"."inci_name"))
);
--> statement-breakpoint
ALTER TABLE "ingredient_aliases" ADD CONSTRAINT "ingredient_aliases_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_active_class_id_active_classes_id_fk" FOREIGN KEY ("active_class_id") REFERENCES "public"."active_classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ingredients_inci_name_lower_unique" ON "ingredients" USING btree (lower("inci_name"));