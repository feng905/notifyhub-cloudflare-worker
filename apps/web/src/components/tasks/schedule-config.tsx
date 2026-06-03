"use client";

import type { ScheduleType, ScheduleConfig } from "@/types";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScheduleTypeLabels, WeekdayLabels, MonthLabels } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

const scheduleTypes: ScheduleType[] = [
  "once",
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "every_n_months",
  "specific_months",
];

interface ScheduleConfigProps {
  value: ScheduleConfig;
  scheduleType: ScheduleType;
  onTypeChange: (type: ScheduleType) => void;
  onChange: (config: ScheduleConfig) => void;
}

export function ScheduleConfigForm({
  value,
  scheduleType,
  onTypeChange,
  onChange,
}: ScheduleConfigProps) {
  const updateConfig = (partial: Partial<ScheduleConfig>) => {
    onChange({ ...value, ...partial });
  };

  return (
    <div className="space-y-4">
      {/* Schedule type */}
      <div className="space-y-2">
        <Label>调度类型</Label>
        <Select value={scheduleType} onValueChange={(v) => onTypeChange(v as ScheduleType)}>
          <SelectTrigger>
            <SelectValue placeholder="选择调度类型" />
          </SelectTrigger>
          <SelectContent>
            {scheduleTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {ScheduleTypeLabels[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Time selection - common to all types */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>小时</Label>
          <Select
            value={String(value.hour)}
            onValueChange={(v) => updateConfig({ hour: Number(v) })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 24 }, (_, i) => (
                <SelectItem key={i} value={String(i)}>
                  {String(i).padStart(2, "0")}:00
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>分钟</Label>
          <Select
            value={String(value.minute)}
            onValueChange={(v) => updateConfig({ minute: Number(v) })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                <SelectItem key={m} value={String(m)}>
                  :{String(m).padStart(2, "0")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Once: date picker */}
      {scheduleType === "once" && (
        <div className="space-y-2">
          <Label>执行日期</Label>
          <Input
            type="date"
            value={value.date || ""}
            onChange={(e) => updateConfig({ date: e.target.value })}
          />
        </div>
      )}

      {/* Weekly: weekday */}
      {scheduleType === "weekly" && (
        <div className="space-y-2">
          <Label>星期几</Label>
          <Select
            value={String(value.weekday ?? 1)}
            onValueChange={(v) => updateConfig({ weekday: Number(v) })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(WeekdayLabels).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Monthly/Quarterly: day of month */}
      {(scheduleType === "monthly" || scheduleType === "quarterly") && (
        <div className="space-y-2">
          <Label>每月几号</Label>
          <Select
            value={String(value.day ?? 1)}
            onValueChange={(v) => updateConfig({ day: Number(v) })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d}日
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Every N months */}
      {scheduleType === "every_n_months" && (
        <>
          <div className="space-y-2">
            <Label>每隔N个月</Label>
            <Input
              type="number"
              min={1}
              max={12}
              value={value.everyNMonths ?? 2}
              onChange={(e) => updateConfig({ everyNMonths: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <Label>每月几号</Label>
            <Select
              value={String(value.day ?? 1)}
              onValueChange={(v) => updateConfig({ day: Number(v) })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d}日
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </>
      )}

      {/* Specific months */}
      {scheduleType === "specific_months" && (
        <>
          <div className="space-y-2">
            <Label>选择月份</Label>
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                const isSelected = value.months?.includes(m) ?? false;
                return (
                  <label
                    key={m}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-md border p-2 text-sm transition-colors ${
                      isSelected ? "border-primary bg-primary/10" : "hover:bg-accent"
                    }`}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(checked) => {
                        const currentMonths = value.months || [];
                        const newMonths = checked
                          ? [...currentMonths, m].sort((a, b) => a - b)
                          : currentMonths.filter((month) => month !== m);
                        updateConfig({ months: newMonths });
                      }}
                    />
                    {MonthLabels[m]}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="space-y-2">
            <Label>每月几号</Label>
            <Select
              value={String(value.day ?? 1)}
              onValueChange={(v) => updateConfig({ day: Number(v) })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d}日
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </>
      )}
    </div>
  );
}
