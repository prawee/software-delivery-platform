CREATE TABLE "platform"."operation" (
	"workspace_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"operation_id" text NOT NULL,
	"request_hash" text NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operation_workspace_id_actor_id_operation_id_pk" PRIMARY KEY("workspace_id","actor_id","operation_id")
);
--> statement-breakpoint
CREATE TABLE "platform"."outbox_event" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"type" text NOT NULL,
	"version" integer NOT NULL,
	"actor_id" text NOT NULL,
	"correlation_id" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "platform"."project" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "project_id_workspace_id_unique" UNIQUE("id","workspace_id")
);
--> statement-breakpoint
CREATE TABLE "platform"."status_transition" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"operation_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"from_status" text NOT NULL,
	"to_status" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform"."work_item" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"project_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"assignee_id" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_item_id_workspace_id_unique" UNIQUE("id","workspace_id"),
	CONSTRAINT "item_status" CHECK ("platform"."work_item"."status" in ('Backlog','Ready','In Progress','Code Review','Testing','Done')),
	CONSTRAINT "item_version" CHECK ("platform"."work_item"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "platform"."operation" ADD CONSTRAINT "operation_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."operation" ADD CONSTRAINT "operation_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."outbox_event" ADD CONSTRAINT "outbox_event_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."outbox_event" ADD CONSTRAINT "outbox_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."project" ADD CONSTRAINT "project_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."project" ADD CONSTRAINT "project_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."status_transition" ADD CONSTRAINT "status_transition_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."status_transition" ADD CONSTRAINT "status_transition_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."status_transition" ADD CONSTRAINT "history_item_scope" FOREIGN KEY ("work_item_id","workspace_id") REFERENCES "platform"."work_item"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item" ADD CONSTRAINT "work_item_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "platform"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item" ADD CONSTRAINT "work_item_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item" ADD CONSTRAINT "work_item_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "platform"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform"."work_item" ADD CONSTRAINT "item_project_scope" FOREIGN KEY ("project_id","workspace_id") REFERENCES "platform"."project"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "status_transition_work_item_id_workspace_id_index" ON "platform"."status_transition" USING btree ("work_item_id","workspace_id");--> statement-breakpoint
CREATE INDEX "work_item_workspace_id_assignee_id_index" ON "platform"."work_item" USING btree ("workspace_id","assignee_id");