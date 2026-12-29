import { changePercent } from '../utils/compression';
import { formatPercentFa } from '../utils/format';

export default function SizeChange({
  original,
  compressed,
}: {
  original: number;
  compressed: number;
}) {
  if (!original || !compressed) {
    return <>—</>;
  }
  const change = changePercent(original, compressed);
  const magnitude = Math.abs(change);
  if (!change) {
    return (
      <>
        بدون تغییر <bdi dir="ltr">۰٪</bdi>
      </>
    );
  }
  return (
    <>
      {change > 0 ? 'افزایش' : 'کاهش'}{' '}
      <bdi dir="ltr">
        {change > 0 ? '+' : '−'}
        {formatPercentFa(magnitude, magnitude < 0.05 ? 6 : 1)}
      </bdi>
    </>
  );
}
