// The short route line that joins a From field to a To field, so the two
// read as one trip: an open stop, a road and a filled stop (the start and
// the end). Side by side (Home route finder) it runs across; with the fields
// stacked (Send and Carry forms) it runs down beside them. Decorative only:
// the labels "From" and "To" say what each field is.
export default function RouteJoin({ vertical = false, className = '' }) {
  return (
    <span aria-hidden="true"
      className={`flex shrink-0 items-center text-brand-ink ${vertical ? 'flex-col pb-[1.3rem] pt-[2.6rem]' : 'pb-[1.125rem]'} ${className}`}>
      <span className="size-2.5 rounded-full border-2 border-current" />
      <span className={vertical ? 'w-0.5 flex-1 bg-current' : 'h-0.5 w-4 bg-current'} />
      <span className="size-2.5 bg-current" />
    </span>
  )
}
