/** Suspense fallback for a page: its title (when known) and placeholder blocks while the data loads. */
export function PageLoading({ title, wide = true, chat = false }: { title?: string; wide?: boolean; chat?: boolean }) {
  return (
    <div className="scrollarea" aria-busy="true">
      <div className={'wrap' + (wide ? ' wide' : '')}>
        <span className="sronly" role="status">Loading</span>
        {title ? <h1 className="hello">{title}</h1> : <div className="skel skelh" />}
        <div className="skel skelline" />
        {chat ? <><div className="skel skelmsg" /><div className="skel skelblock" /></> : <><div className="skel skelblock" /><div className="skel skelblock short" /></>}
      </div>
    </div>
  );
}
