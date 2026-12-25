type DetailListProps = { details: { term: string; value: React.ReactNode }[] };

/** Everything about something, for whoever may not change it. A value may take several lines. */
export function DetailList({ details }: DetailListProps) {
  return (
    <dl className="flex flex-col gap-4">
      {details.map(({ term, value }) => (
        <div key={term}>
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="font-medium whitespace-pre-line wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
