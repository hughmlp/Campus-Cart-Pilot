import { useMemo } from 'react';
import { Crosshair, ShoppingBasket, Store, Wallet } from 'lucide-react';
import type { ResearchParticipant } from '@workspace/api-client-react';

const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(cents / 100);
const median = (values: number[]) => { if (!values.length) return 0; const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

type Group = { label: string; people: number; budgets: number[]; connected: number; items: Map<string, number> };

// Everything here is computed from the records the dashboard already has, so it works the same on real pilot data and on the sample.
export function FounderInsights({ records, supported, sample }: { records: ResearchParticipant[]; supported: string[]; sample: boolean }) {
  const insights = useMemo(() => {
    const withItem = records.filter(r => r.item);
    const byMerchant = new Map<string, Group>();
    const byItem = new Map<string, { people: number; budgets: number[] }>();
    withItem.forEach(r => {
      const key = r.merchant ?? '(no store named)';
      const group: Group = byMerchant.get(key) ?? { label: key, people: 0, budgets: [], connected: 0, items: new Map() };
      group.people += 1;
      if (r.budgetCents != null) group.budgets.push(r.budgetCents);
      if (r.setupCompletions > 0) group.connected += 1;
      group.items.set(r.item!, (group.items.get(r.item!) ?? 0) + 1);
      byMerchant.set(key, group);
      const entry: { people: number; budgets: number[] } = byItem.get(r.item!) ?? { people: 0, budgets: [] };
      entry.people += 1; if (r.budgetCents != null) entry.budgets.push(r.budgetCents);
      byItem.set(r.item!, entry);
    });
    const supportedLower = supported.map(s => s.toLowerCase());
    const merchants = [...byMerchant.values()].filter(g => g.label !== '(no store named)').map(g => ({
      ...g, isSupported: supportedLower.includes(g.label.toLowerCase()), medianBudget: median(g.budgets),
      topItem: [...g.items].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
      demand: g.budgets.reduce((n, b) => n + b, 0),
    })).sort((a, b) => b.people - a.people || b.demand - a.demand);
    const items = [...byItem].map(([label, v]) => ({ label, people: v.people, medianBudget: median(v.budgets) })).sort((a, b) => b.people - a.people);
    const unnamed = byMerchant.get('(no store named)')?.people ?? 0;
    const totalBudget = withItem.reduce((n, r) => n + (r.budgetCents ?? 0), 0);
    return { merchants, items, unnamed, total: withItem.length, totalBudget, targets: merchants.filter(m => !m.isSupported).slice(0, 5) };
  }, [records, supported]);

  if (!insights.total) return null;
  const maxItems = Math.max(1, ...insights.items.slice(0, 8).map(i => i.people));
  return <section data-testid="section-founder-insights" className="mt-14">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mono text-[10px] tracking-widest text-[#8a6a35]">FOUNDER VIEW</p><h2 className="display text-4xl">What people want an agent to buy.</h2><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Requests, not purchases. Counts are people, so one person asking twice does not move a ranking.{sample ? ' This is invented sample data.' : ''}</p></div></div>
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        { label: 'Requests with an item', value: String(insights.total), icon: ShoppingBasket, note: 'People who named something' },
        { label: 'Total requested spend', value: money(insights.totalBudget), icon: Wallet, note: 'Sum of maximum budgets' },
        { label: 'Named no store', value: `${Math.round(insights.unnamed / insights.total * 100)}%`, icon: Store, note: 'The agent would choose the retailer' },
      ].map(card => <div key={card.label} className="rounded-[22px] border border-border bg-card p-5"><div className="flex justify-between text-xs font-semibold text-muted-foreground"><span>{card.label}</span><card.icon size={16} className="text-[#af8550]"/></div><p className="display mt-5 text-4xl leading-none">{card.value}</p><p className="mt-2 text-xs text-muted-foreground">{card.note}</p></div>)}
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <div className="rounded-[26px] border border-border bg-card p-6 sm:p-8"><h3 className="display text-3xl">Most requested items</h3><p className="mt-2 mb-6 text-xs text-muted-foreground">With the typical maximum budget</p><div className="space-y-4">{insights.items.slice(0, 8).map(entry => <div key={entry.label}><div className="mb-1.5 flex justify-between gap-4 text-sm"><span className="font-semibold">{entry.label}</span><span className="font-mono text-xs text-muted-foreground">{entry.people} · ~{money(entry.medianBudget)}</span></div><div className="h-2 overflow-hidden rounded-full bg-[#eae4d7]"><div className="h-full rounded-full bg-[#b78b4b]" style={{ width: `${entry.people / maxItems * 100}%` }}/></div></div>)}</div></div>
      <div className="rounded-[26px] border border-[#d6c49f] bg-[#f1e4cc] p-6 sm:p-8"><div className="flex items-start justify-between"><div><h3 className="display text-3xl">Retailers to target first</h3><p className="mt-2 mb-6 text-xs text-[#66553d]">Stores people name that the pilot cannot buy from yet. Each one is demand we could not serve.</p></div><Crosshair size={20} className="text-[#aa8047]"/></div>{insights.targets.length ? <ol className="space-y-4">{insights.targets.map((m, i) => <li key={m.label} className="flex items-baseline justify-between gap-4 text-sm"><span><span className="mr-2 font-mono text-xs text-[#8a6a35]">{i + 1}</span><span className="font-semibold">{m.label}</span><span className="block pl-5 text-xs text-[#66553d]">mostly {m.topItem.toLowerCase()}</span></span><span className="whitespace-nowrap font-mono text-xs text-[#66553d]">{m.people} people · ~{money(m.medianBudget)}</span></li>)}</ol> : <p className="text-sm text-[#66553d]">Every store people named is already supported.</p>}</div>
    </div>
    <div className="mt-6 overflow-x-auto rounded-[22px] border border-border bg-card"><table className="w-full min-w-[640px] border-collapse text-left text-xs"><thead className="border-b border-border bg-[#eae4d7] text-muted-foreground"><tr>{['Store', 'People', 'Typical budget', 'Top item', 'Connected a card', 'Supported?'].map(h => <th key={h} className="px-5 py-4 font-bold">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{insights.merchants.slice(0, 10).map(m => <tr key={m.label}><td className="px-5 py-3 font-semibold">{m.label}</td><td className="px-5 py-3">{m.people}</td><td className="px-5 py-3">{money(m.medianBudget)}</td><td className="px-5 py-3">{m.topItem}</td><td className="px-5 py-3">{m.connected} of {m.people}</td><td className="px-5 py-3">{m.isSupported ? 'Yes' : <span className="text-[#9b6b31]">No, a gap</span>}</td></tr>)}</tbody></table></div>
  </section>;
}
