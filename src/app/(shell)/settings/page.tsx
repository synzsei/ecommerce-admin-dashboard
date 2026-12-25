import { Settings, Store } from "lucide-react";
import type { Metadata } from "next";
import { EditForm } from "@/app/edit-form";
import { ImageForm } from "@/app/image-form";
import { BentoGrid, Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SelectField } from "@/components/select-field";
import { StoreLogo } from "@/components/store-logo";
import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import { currencies, currencyNames, writeAmount } from "@/operations/money";
import { writeTaxRate } from "@/operations/order-totals";
import { isAllowed } from "@/operations/permissions";
import { getStoreSettings } from "@/operations/store-settings";
import { describeTimeZone, formatMoment, timeZones } from "@/operations/time-zone";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { changeLogo, changeStoreSettings, removeLogo } from "./actions";

export const metadata: Metadata = { title: "Store Settings" };

export default async function StoreSettingsPage() {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "settings:manage")) return <NotAllowed actor={actor} />;

  const dependencies = getDependencies();
  const settings = await getStoreSettings(dependencies, actor);
  const { logo, currency, isCurrencyLocked, timeZone } = settings;
  // What the fields of each form start with, as someone would type it.
  const contact = {
    name: settings.name,
    email: settings.email ?? "",
    phone: settings.phone ?? "",
    address: settings.address ?? "",
  };
  const sales = {
    taxRate: writeTaxRate(settings.taxRate),
    shippingFee: writeAmount(settings.shippingFee),
    lowStockThreshold: String(settings.lowStockThreshold),
    salesTarget: writeAmount(settings.salesTarget),
  };

  return (
    <>
      <PageHeadline>
        How your <IconPill icon={Store} /> store <IconPill icon={Settings} tone="inverse" /> works
      </PageHeadline>
      <BentoGrid>
        <Card title="Name and contact details" className="sm:col-span-2 lg:row-span-2">
          <EditForm what="name and contact details" saved={contact} onSave={changeStoreSettings}>
            <TextField label="Store name" name="name" required defaultValue={contact.name} />
            <TextField label="Email" name="email" type="email" defaultValue={contact.email} />
            <TextField label="Phone" name="phone" type="tel" defaultValue={contact.phone} />
            <TextAreaField label="Address" name="address" defaultValue={contact.address} />
          </EditForm>
        </Card>
        <Card title="Logo" className="sm:col-span-2">
          <ImageForm
            what="logo"
            subject="The logo"
            hasImage={Boolean(logo)}
            onUpload={changeLogo}
            onRemove={removeLogo}
          >
            {logo && <StoreLogo logo={logo} size="large" />}
          </ImageForm>
        </Card>
        <Card title="Currency and time zone" className="sm:col-span-2">
          <p className="text-muted-foreground">
            {isCurrencyLocked
              ? "The currency can no longer change, because there are Orders in it."
              : "A new currency does not convert anything: $5.00 becomes €5.00. Once there is an Order, it can no longer change."}
          </p>
          <EditForm
            what={isCurrencyLocked ? "time zone" : "currency and time zone"}
            saved={isCurrencyLocked ? { timeZone } : { currency, timeZone }}
            onSave={changeStoreSettings}
          >
            <SelectField
              label="Currency"
              name="currency"
              defaultValue={currency}
              disabled={isCurrencyLocked}
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencyNames.of(code)} ({code})
                </option>
              ))}
            </SelectField>
            <SelectField label="Time zone" name="timeZone" defaultValue={timeZone}>
              {timeZones.map((zone) => (
                <option key={zone} value={zone}>
                  {describeTimeZone(zone)}
                </option>
              ))}
            </SelectField>
            <p className="text-muted-foreground">
              For the Store it is now {formatMoment(dependencies.clock.now(), timeZone)}.
            </p>
          </EditForm>
        </Card>
        <Card title="Sales and stock" className="sm:col-span-2 lg:col-span-4">
          <EditForm what="sales and stock settings" saved={sales} onSave={changeStoreSettings}>
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                label="Tax rate (%)"
                name="taxRate"
                inputMode="decimal"
                required
                defaultValue={sales.taxRate}
              />
              <TextField
                label={`Shipping fee (${currency})`}
                name="shippingFee"
                inputMode="decimal"
                required
                defaultValue={sales.shippingFee}
              />
              <TextField
                label="Low-stock threshold"
                name="lowStockThreshold"
                inputMode="numeric"
                required
                defaultValue={sales.lowStockThreshold}
              />
              <TextField
                label={`Monthly Sales Target (${currency})`}
                name="salesTarget"
                inputMode="decimal"
                required
                defaultValue={sales.salesTarget}
              />
            </div>
          </EditForm>
        </Card>
      </BentoGrid>
    </>
  );
}
