export default function ReportsPage() {
  return (
    <div className="p-5 lg:p-8">
      <h1 className="text-2xl font-bold text-[#102a43]">Reports</h1>
      <p className="mt-1 text-sm text-[#627d98]">Print room lists and download examination registers.</p>
      <section className="mt-6 grid gap-4 md:grid-cols-3">
        {["Individual Room Lists","Master Allocation Register","Room Occupancy Report"].map((title) => (
          <article key={title} className="rounded-lg border border-[#dde5ed] bg-white p-5"><h2 className="font-bold text-[#243b53]">{title}</h2><button className="mt-5 text-sm font-semibold text-[#486581]">Generate report</button></article>
        ))}
      </section>
    </div>
  );
}
