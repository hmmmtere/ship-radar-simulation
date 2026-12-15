import { HardwareComponentStatus } from '../types/radar';

interface ComponentStatusPanelProps {
  components: HardwareComponentStatus[];
}

export function ComponentStatusPanel({ components }: ComponentStatusPanelProps) {
  return (
    <section className="rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
      <div className="mb-2.5 flex items-center justify-between border-b border-[#17263D] pb-2">
        <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
          Radar System Components
        </h2>
        <span className="font-mono text-[11px] text-slate-400">8 Subsystems</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#17263D] text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <th className="py-1.5 pr-2">Component</th>
              <th className="py-1.5 px-2">Function</th>
              <th className="py-1.5 pl-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#132036]">
            {components.map((comp) => {
              const isOn = comp.status === 'ON' || comp.status === 'ACTIVE';
              const isAlarmActive = comp.id === 'alarm' && isOn;
              return (
                <tr key={comp.id} className="hover:bg-[#0F1B30]/60">
                  <td className="py-2 pr-2 font-medium text-slate-200 whitespace-nowrap">
                    {comp.name}
                  </td>
                  <td className="py-2 px-2 text-[11px] text-slate-400">
                    {comp.functionDesc}
                  </td>
                  <td className="py-2 pl-2 text-right font-mono text-[11px] font-semibold whitespace-nowrap">
                    <span
                      className={
                        isAlarmActive
                          ? 'text-rose-400'
                          : isOn
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                      }
                    >
                      {isAlarmActive ? '▲ ACTIVE' : isOn ? `● ${comp.status}` : `○ ${comp.status}`}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
