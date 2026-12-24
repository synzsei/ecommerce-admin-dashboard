import clsx from "clsx";

const tones = {
  plain: "bg-card text-foreground",
  tint: "bg-tint text-foreground",
  primary: "surface-primary",
  ink: "surface-ink",
};

type CardTone = keyof typeof tones;

/** The grid that cards sit in: one column on phones, four on wide screens. */
export function BentoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

type CardProps = {
  title: string;
  tone?: CardTone;
  /** For the card's place in the grid, such as lg:col-span-2. Its look comes from the tone. */
  className?: string;
  children: React.ReactNode;
};

export function Card({ title, tone = "plain", className, children }: CardProps) {
  return (
    <section
      className={clsx("flex min-w-0 flex-col gap-3 rounded-card p-6", tones[tone], className)}
    >
      <h2 className="font-display text-xl font-medium wrap-break-word">{title}</h2>
      {children}
    </section>
  );
}

/** What a card has to say, set large at its foot. Any explanation goes below it. */
export function CardFigure({ children }: { children: React.ReactNode }) {
  return <p className="mt-auto pt-10 font-display text-3xl wrap-anywhere">{children}</p>;
}
