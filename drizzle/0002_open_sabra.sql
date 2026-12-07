ALTER TABLE "agreements" ADD COLUMN "signed_pdf_url" text;--> statement-breakpoint
ALTER TABLE "agreements" ADD COLUMN "signed_uploaded_by" text;--> statement-breakpoint
ALTER TABLE "agreements" ADD COLUMN "signed_uploaded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "irn" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "irn_ack_no" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "irn_ack_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "irn_qr" text;