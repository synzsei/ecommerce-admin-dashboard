import { Blocks, Palette } from "lucide-react";
import type { Metadata } from "next";
import { z } from "zod";
import { readListView } from "@/app/list-view";
import { Avatar } from "@/components/avatar";
import { Button, buttonStyle } from "@/components/button";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { ChangeMessage } from "@/components/change-message";
import { Checkbox } from "@/components/checkbox";
import { DataTable, Table } from "@/components/data-table";
import { ActivityList } from "@/components/activity-list";
import { DetailList } from "@/components/detail-list";
import { NewPasswordField } from "@/components/new-password-field";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { ProductImage } from "@/components/product-image";
import { SaveOutcome } from "@/components/save-outcome";
import { SegmentedMeter } from "@/components/segmented-meter";
import { SelectField } from "@/components/select-field";
import { StatusDot } from "@/components/status-dot";
import { StockCount } from "@/components/stock-count";
import { StoreLogo } from "@/components/store-logo";
import { TabPills } from "@/components/tab-pills";
import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import { listViewShape } from "@/operations/list-view";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { ExampleChoice } from "./example-choice";
import { ExampleDialog } from "./example-dialog";
import { ExampleMenu } from "./example-menu";

export const metadata: Metadata = { title: "Building blocks" };

/** A leaf, wider than it is high. */
const exampleLogo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 24"><path d="M0 12Q20-12 40 12 20 36 0 12"/></svg>',
)}`;

const exampleViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "stock"]).default("name"),
  stock: z.enum(["low"]).optional(),
  since: z.iso.date().optional(),
});

const exampleTable = {
  names: { one: "example", many: "examples" },
  listView: readListView("/building-blocks", exampleViewInput, {}),
  columns: [
    { header: "Name", sort: "name" as const, cell: ({ name }: { name: string }) => name },
    {
      header: "Stock",
      sort: "stock" as const,
      kind: "number" as const,
      cell: ({ stock }: { stock: number }) => <StockCount stock={stock} isLow={stock < 5} />,
    },
    {
      header: "Actions",
      kind: "actions" as const,
      cell: () => <Button variant="secondary">Change</Button>,
    },
  ],
};

const exampleRows = [
  { id: "1", name: "Oak side table", stock: 12 },
  { id: "2", name: "Wool rug", stock: 3 },
];

/**
 * Every block that pages are made of, for whoever builds the next page and for the browser tests
 * to check in each look. Nothing in the dashboard links here, and the figures are made up.
 */
export default async function BuildingBlocksPage() {
  await requireActingStaffMember();

  return (
    <>
      <PageHeadline>
        Building <IconPill icon={Blocks} /> blocks <IconPill icon={Palette} tone="inverse" />
      </PageHeadline>
      <TabPills
        label="Example tabs"
        tabs={[
          { href: "/building-blocks", label: "Open tab" },
          { href: "/", label: "Other tab" },
        ]}
      />
      <BentoGrid>
        <Card title="Meter on a plain card" className="sm:col-span-2">
          <SegmentedMeter label="Paid Orders shipped" value={18} max={24} valueText="18 of 24" />
        </Card>
        <Card title="Meter on a dark card" tone="ink" className="sm:col-span-2">
          <SegmentedMeter label="Sales Target" value={6200} max={10000} valueText="62%" />
        </Card>
        <Card title="Meter on a tinted card" tone="tint" className="sm:col-span-2">
          <SegmentedMeter label="Nearly done" value={99} max={100} valueText="99 of 100" />
        </Card>
        <Card title="Meter on an accent card" tone="primary" className="sm:col-span-2">
          <SegmentedMeter label="Past its target" value={13} max={10} valueText="130%" />
          <Button variant="secondary">On an accent card</Button>
        </Card>
        <Card title="Buttons, menu, avatar and logo" className="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button disabled>Disabled</Button>
            <a href="#content" className={buttonStyle("secondary")}>
              Link
            </a>
            <ExampleMenu />
            <ExampleDialog />
            <Avatar name="Ada Park" image={null} />
            <Avatar name="Ada Park" image={null} size="large" />
            <StoreLogo logo={exampleLogo} />
            <StoreLogo logo={exampleLogo} size="large" />
          </div>
        </Card>
        <Card title="Product images" className="sm:col-span-2">
          <div className="flex items-end gap-4">
            <ProductImage src={exampleLogo} description="A leaf" />
            <ProductImage src={null} />
            <span className="w-40">
              <ProductImage src={null} size="large" />
            </span>
          </div>
        </Card>
        <Card title="Inputs" className="sm:col-span-2">
          <TextField label="Empty input" placeholder="With a placeholder" />
          <TextField label="Filled input" defaultValue="Oak side table" />
          <TextAreaField label="Several lines" defaultValue={"1 Fern Way\n10115 Berlin"} />
          <NewPasswordField label="New password" />
          <SelectField label="Select">
            <option>First option</option>
            <option>Second option</option>
          </SelectField>
          <ExampleChoice />
          <p className="flex gap-3">
            <Checkbox label="Empty checkbox" /> <Checkbox label="Checked" defaultChecked />{" "}
            Checkboxes
          </p>
        </Card>
        <Card title="Figure" className="sm:col-span-2">
          <CardFigure>What the card says</CardFigure>
          <p className="text-muted-foreground">An explanation below it.</p>
        </Card>
        <Card title="Status colors" className="sm:col-span-2">
          <ul className="flex flex-wrap gap-2 font-medium">
            <li className="rounded-control bg-success-soft px-4 py-2 text-success">Success</li>
            <li className="rounded-control bg-warning-soft px-4 py-2 text-warning">Warning</li>
            <li className="rounded-control bg-error-soft px-4 py-2 text-error">Error</li>
          </ul>
          <p className="flex flex-wrap gap-4">
            <span className="text-success">
              <StatusDot tone="success" /> Success
            </span>
            <span className="text-warning">
              <StatusDot tone="warning" /> Warning
            </span>
            <span className="text-error">
              <StatusDot tone="error" /> Error
            </span>
          </p>
          <div>
            <StatusDot tone="neutral" /> None of these, in the colors of the Theme Preset
          </div>
        </Card>
        <Card title="Change messages" className="sm:col-span-2">
          <ChangeMessage result={{ text: "Your name was changed.", isProblem: false }} />
          <ChangeMessage result={{ text: "That did not work. Try again.", isProblem: true }} />
          <ChangeMessage
            result={{
              text: "Something is in the way.",
              isProblem: true,
              link: { href: "/building-blocks", label: "Open it" },
            }}
          />
        </Card>
        <Card title="Details that cannot be changed" className="sm:col-span-2">
          <DetailList
            details={[
              { term: "Name", value: "Sample" },
              { term: "Several lines", value: "The first\nThe second" },
            ]}
          />
        </Card>
        <Card title="Activity list" className="sm:col-span-2">
          <ActivityList
            timeZone="UTC"
            entries={[
              {
                id: 1,
                at: new Date("2026-03-10T09:00:00Z"),
                by: "Sample",
                description: "Changed something",
              },
              {
                id: 2,
                at: new Date("2026-03-11T16:30:00Z"),
                by: "Sample",
                description: "Changed something else",
              },
            ]}
          />
        </Card>
        <Card title="Chart colors" className="sm:col-span-2">
          <div aria-hidden className="mt-auto flex h-24 items-end gap-1">
            <span data-bar className="h-full flex-1 rounded-segment bg-chart-1" />
            <span data-bar className="h-3/4 flex-1 rounded-segment bg-chart-2" />
          </div>
          <p className="text-muted-foreground">For two related measures, side by side.</p>
        </Card>
        <Card title="Table" className="sm:col-span-2 lg:col-span-4">
          <DataTable
            {...exampleTable}
            list={Promise.resolve({ rows: exampleRows, total: 27, page: 1, pageCount: 2 })}
            searchLabel="Search the table"
            filters={[
              {
                name: "stock",
                label: "Filter",
                any: "Any stock",
                options: [{ value: "low", label: "Low Stock" }],
              },
              { name: "since", label: "Filter by day", isDay: true },
            ]}
            empty=""
          />
        </Card>
        <Card title="Short table" className="sm:col-span-2 lg:col-span-4">
          <Table label="A few examples" isWide columns={exampleTable.columns} rows={exampleRows} />
        </Card>
        <Card title="Table without rows" className="sm:col-span-2 lg:col-span-4">
          <DataTable
            {...exampleTable}
            names={{ one: "sample", many: "samples" }}
            list={Promise.resolve({
              rows: exampleRows.slice(0, 0),
              total: 0,
              page: 1,
              pageCount: 1,
            })}
            searchLabel="Search the empty table"
            empty="How the first one gets here."
          />
        </Card>
      </BentoGrid>
      {/* On the backdrop, where a form's own Save button is. */}
      <div className="flex flex-wrap items-center gap-6">
        {(["not started", "under way", "done", "failed"] as const).map((saving) => (
          <SaveOutcome
            key={saving}
            saving={saving}
            hasUnsaved={saving === "not started"}
            done="Saved"
            failed="Not saved. Try again."
          />
        ))}
      </div>
    </>
  );
}
