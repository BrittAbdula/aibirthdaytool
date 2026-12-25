import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { FreeModelStats } from '@/lib/free-model-stats';
import { FREE_MODEL_GROUPS, FREE_MODEL_GROUPS_V1 } from '@/lib/svg-models';

function rate(count: number, total: number) {
  return total ? (100 * count / total).toFixed(1) + '%' : '—';
}

export function FreeModelComparison({ rows }: { rows: FreeModelStats[] }) {
  return <Card>
    <CardHeader>
      <CardTitle>免费动画卡模型实验</CardTitle>
      <p className="text-sm text-slate-500">按首次分配日期筛选用户，统计他们在所选日期内申请的 SVG 和 HTML 卡。兜底交付仍归入最初分组。</p>
    </CardHeader>
    <CardContent className="overflow-x-auto">
      {(['v2', 'v1'] as const).map(phase => <section key={phase} className="mb-5">
        <h3 className="mb-2 font-semibold">{phase === 'v2' ? '第二期 · 当前流量' : '第一期 · 历史流量'}</h3>
        <Table>
          <TableHeader><TableRow>
            {['主模型', '目标流量', '入组用户', '申请张数', '主模型完成率', '含兜底完成率', '已交付卡保存率', '已报告 credits', '有费用记录 / 调用', '7 天首付人数 / 可观察用户', '7 天首付率', '公开保存示例'].map(label =>
              <TableHead className="whitespace-nowrap" key={label}>{label}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{(phase === 'v2' ? FREE_MODEL_GROUPS : FREE_MODEL_GROUPS_V1).map(({ model, percent }) => {
            const row = rows.find(item => item.phase === phase && item.model === model);
            return <TableRow key={model}>
              <TableCell className="whitespace-nowrap font-medium">{model}</TableCell>
              <TableCell>{percent}%</TableCell><TableCell>{row?.users ?? 0}</TableCell><TableCell>{row?.cards ?? 0}</TableCell>
              <TableCell>{rate(row?.primaryDelivered ?? 0, row?.settled ?? 0)}</TableCell>
              <TableCell>{rate(row?.delivered ?? 0, row?.settled ?? 0)}</TableCell>
              <TableCell>{rate(row?.saved ?? 0, row?.delivered ?? 0)}</TableCell>
              <TableCell>{row?.credits?.toFixed(2) ?? '—'}</TableCell><TableCell>{row?.pricedCalls ?? 0} / {row?.calls ?? 0}</TableCell>
              <TableCell>{row?.paid ?? 0} / {row?.eligible ?? 0}</TableCell><TableCell>{rate(row?.paid ?? 0, row?.eligible ?? 0)}</TableCell>
              <TableCell>{row?.sampleId ? <a className="text-blue-700 underline" href={`/to/${encodeURIComponent(row.sampleId)}`} target="_blank" rel="noreferrer">查看卡片</a> : '—'}</TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
      </section>)}
      <p className="mt-3 text-sm text-slate-500">两期独立统计。同一用户跨期时，两个 7 天观察窗口可能重叠，各组首付人数不能直接相加。完成率按已结束任务计算。首付率只统计入组前无真实付款、且已观察满 7 天的用户，按入组后 7 天内首次实际支付卡包或订阅去重计算。</p>
    </CardContent>
  </Card>;
}
