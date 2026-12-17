CREATE TABLE "platform"."comment" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comment_body" CHECK (char_length("platform"."comment"."body") between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "platform"."label" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "label_id_workspace_id_unique" UNIQUE("id","workspace_id"),
	CONSTRAINT "label_name" CHECK (char_length("platform"."label"."name") between 1 and 50),
	CONSTRAINT "label_color" CHECK ("platform"."label"."color" ~ '^#[0-9a-fA-F]{6}$')
);
--> statement-breakpoint
CREATE TABLE "platform"."label_change" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"added" text[] NOT NULL,
	"removed" text[] NOT NULL,
	"operation_id" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform"."wip_limit" (
	"workspace_id" text NOT NULL,
	"project_id" text NOT NULL,
	"status" text NOT NULL,
	"limit" integer NOT NULL,
	"mode" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wip_limit_project_id_status_pk" PRIMARY KEY("project_id","status"),
	CONSTRAINT "wip_limit_status" CHECK ("platform"."wip_limit"."status" in ('Ready','In Progress','Code Review','Testing')),
	CONSTRAINT "wip_limit_limit" CHECK ("platform"."wip_limit"."limit" >= 1),
	CONSTRAINT "wip_limit_mode" CHECK ("platform"."wip_limit"."mode" in ('warn','block'))
);
--> statement-breakpoint
CREATE TABLE "platform"."work_item_label" (
	"workspace_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"label_id" text NOT NULL,
	CONSTRAINT "work_item_label_work_item_id_label_id_pk" PRIMARY KEY("work_item_id","label_id")
);
--> statement-breakpoint
ALTER TABLE "platform"."comment" ADD CONSTRAINT "comment_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."comment" ADD CONSTRAINT "comment_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."comment" ADD CONSTRAINT "comment_item_scope" FOREIGN KEY ("work_item_id","workspace_id") REFERENCES "platform"."work_item"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."label" ADD CONSTRAINT "label_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."label" ADD CONSTRAINT "label_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."label_change" ADD CONSTRAINT "label_change_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."label_change" ADD CONSTRAINT "label_change_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."label_change" ADD CONSTRAINT "label_change_item_scope" FOREIGN KEY ("work_item_id","workspace_id") REFERENCES "platform"."work_item"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."wip_limit" ADD CONSTRAINT "wip_limit_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."wip_limit" ADD CONSTRAINT "wip_limit_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."wip_limit" ADD CONSTRAINT "wip_limit_project_scope" FOREIGN KEY ("project_id","workspace_id") REFERENCES "platform"."project"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item_label" ADD CONSTRAINT "work_item_label_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item_label" ADD CONSTRAINT "work_item_label_item_scope" FOREIGN KEY ("work_item_id","workspace_id") REFERENCES "platform"."work_item"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item_label" ADD CONSTRAINT "work_item_label_label_scope" FOREIGN KEY ("label_id","workspace_id") REFERENCES "platform"."label"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_work_item_id_workspace_id_index" ON "platform"."comment" USING btree ("work_item_id","workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "label_workspace_name" ON "platform"."label" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
CREATE INDEX "label_change_work_item_id_workspace_id_index" ON "platform"."label_change" USING btree ("work_item_id","workspace_id");--> statement-breakpoint
CREATE INDEX "work_item_label_label_id_workspace_id_index" ON "platform"."work_item_label" USING btree ("label_id","workspace_id");--> statement-breakpoint
CREATE INDEX "work_item_project_id_status_index" ON "platform"."work_item" USING btree ("project_id","status");