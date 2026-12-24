import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { ImageForm } from "@/app/image-form";
import { Avatar } from "@/components/avatar";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { roleNames } from "@/operations/roles";
import { listSessions } from "@/operations/sessions";
import { isTwoFactorOn } from "@/operations/two-factor";
import { requireSignedIn } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { DashboardTabs } from "../dashboard-tabs";
import { changePhoto, removePhoto } from "./actions";
import { NameForm } from "./name-form";
import { PasswordForm } from "./password-form";
import { SessionList } from "./session-list";
import { TwoFactorSettings } from "./two-factor-settings";

export const metadata: Metadata = { title: "Your profile" };

const MINUTE = 60 * 1000;
const inWords = new Intl.RelativeTimeFormat("en", { numeric: "always" });

/** Such as "3 hours ago". Less than 10 minutes is just now, because getAuth records use in steps of 5. */
function describeTimeSince(milliseconds: number) {
  const minutes = Math.floor(milliseconds / MINUTE);
  if (minutes < 10) return "just now";
  if (minutes < 60) return inWords.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return inWords.format(-hours, "hour");
  return inWords.format(-Math.floor(hours / 24), "day");
}

export default async function ProfilePage() {
  const { actor, sessionId } = await requireSignedIn();
  const dependencies = getDependencies();
  const [sessions, hasTwoFactor] = await Promise.all([
    listSessions(dependencies, actor),
    isTwoFactorOn(dependencies, actor),
  ]);
  const now = dependencies.clock.now().getTime();

  const rows = sessions.map(({ id, device, lastUsedAt }) => ({
    id,
    device,
    lastUse:
      id === sessionId
        ? "This device, in use now"
        : `Last used ${describeTimeSince(now - lastUsedAt.getTime())}`,
  }));

  return (
    <>
      <PageHeadline>
        Signed in as <IconPill icon={UserRound} /> {actor.name}
      </PageHeadline>
      <DashboardTabs />
      <BentoGrid>
        <Card title="Email" className="sm:col-span-2">
          <CardFigure>{actor.email}</CardFigure>
          <p className="text-muted-foreground">You sign in with this address.</p>
        </Card>
        <Card title="Role" tone="ink" className="sm:col-span-2">
          <CardFigure>{roleNames[actor.role]}</CardFigure>
          <p>Your Role decides what you can see and change.</p>
        </Card>
        <Card title="Name" className="sm:col-span-2">
          <NameForm saved={actor.name} />
        </Card>
        <Card title="Photo" className="sm:col-span-2">
          <ImageForm
            what="photo"
            subject="Your photo"
            hasImage={Boolean(actor.image)}
            onUpload={changePhoto}
            onRemove={removePhoto}
          >
            <Avatar name={actor.name} image={actor.image} size="large" />
          </ImageForm>
        </Card>
        <Card title="Password" className="sm:col-span-2">
          <p className="text-muted-foreground">Changing it signs you out everywhere else.</p>
          <PasswordForm email={actor.email} />
        </Card>
        <Card title="Two-factor sign-in" className="sm:col-span-2">
          <TwoFactorSettings isOn={hasTwoFactor} email={actor.email} />
        </Card>
        <Card title="Where you are signed in" className="sm:col-span-2 lg:col-span-4">
          <SessionList sessions={rows} />
        </Card>
      </BentoGrid>
    </>
  );
}
