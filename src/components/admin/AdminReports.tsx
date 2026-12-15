import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatPaise } from '../../shared/pricing.ts';

interface ReportsResponse {
  daily: Array<{ day: string; totalOrders: number; validOrders: number; revenuePaise: number }>;
  byPaymentMethod: Array<{
    paymentMethod: string;
    paymentStatus: string;
    orderCount: number;
    totalPaise: number;
  }>;
  productPerformance: Array<{ productName: string; unitsSold: number; grossPaise: number }>;
}

export function AdminReports() {
  const { apiFetch, notify } = useApp();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiFetch(`/api/admin/reports?${qs.toString()}`);
      if (res.ok) setReport(await res.json());
    } finally {
      setLoading(false);
    }
  }, [apiFetch, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExportCsv = async () => {
    const qs = new URLSearchParams();
    if (fromDate) qs.set('from', fromDate);
    if (toDate) qs.set('to', toDate);
    const res = await apiFetch(`/api/admin/reports/export.csv?${qs.toString()}`);
    if (!res.ok) {
      notify('Unable to export CSV.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meals-of-wheels-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('CSV report downloaded.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Reports & Exports</h2>
          <p className="text-xs text-[#6B645D]">
            All figures exclude cancelled/rejected orders from recognized sales revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Report from date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-[#D8D2C8] rounded-md"
          />
          <input
            type="date"
            aria-label="Report to date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-[#D8D2C8] rounded-md"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1A1817] hover:bg-[#322E2B] text-white rounded-md"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {loading && !report ? (
        <p className="text-xs text-[#6B645D]">Loading reports...</p>
      ) : report ? (
        <div className="space-y-6">
          {/* Daily Summary */}
          <section className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E0D8]">
              <h3 className="text-sm font-semibold text-[#1A1817]">Daily Sales Summary</h3>
            </div>
            {report.daily.length === 0 ? (
              <p className="p-5 text-xs text-[#6B645D]">No order data in the selected date range.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium text-right">All Orders</th>
                    <th className="py-2.5 px-4 font-medium text-right">Valid Orders</th>
                    <th className="py-2.5 px-4 font-medium text-right">Recognized Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {report.daily.map((row) => (
                    <tr key={row.day}>
                      <td className="py-2.5 px-4 font-mono">{row.day}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right">{row.totalOrders}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right">{row.validOrders}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold">
                        {formatPaise(row.revenuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Payment Breakdown */}
            <section className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E0D8]">
                <h3 className="text-sm font-semibold text-[#1A1817]">Payment Method Breakdown</h3>
              </div>
              {report.byPaymentMethod.length === 0 ? (
                <p className="p-5 text-xs text-[#6B645D]">No payment records yet.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Method</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Orders</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {report.byPaymentMethod.map((r, i) => (
                      <tr key={i}>
                        <td className="py-2.5 px-4 font-mono">{r.paymentMethod}</td>
                        <td className="py-2.5 px-4 font-mono uppercase">{r.paymentStatus}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right">{r.orderCount}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold">
                          {formatPaise(r.totalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Product Performance */}
            <section className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E0D8]">
                <h3 className="text-sm font-semibold text-[#1A1817]">Dish Performance</h3>
              </div>
              {report.productPerformance.length === 0 ? (
                <p className="p-5 text-xs text-[#6B645D]">No completed dish sales yet.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Dish</th>
                      <th className="py-2.5 px-4 font-medium text-right">Units</th>
                      <th className="py-2.5 px-4 font-medium text-right">Gross Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {report.productPerformance.map((p) => (
                      <tr key={p.productName}>
                        <td className="py-2.5 px-4 font-medium text-[#1A1817]">{p.productName}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right">{p.unitsSold}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold">
                          {formatPaise(p.grossPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
