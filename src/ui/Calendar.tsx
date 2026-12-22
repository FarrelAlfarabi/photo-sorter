import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { calendar, pickDay, toDay, type Days } from "../core/choice";
import { colors, s } from "./theme";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** One month at a time. Tap the first day, then the last day. */
export function Calendar({ days, onDays }: { days: Days; onDays(days: Days): void }) {
  const today = toDay(Date.now());
  const [y, m] = (days.from ?? today).split("-").map(Number);
  const [shown, setShown] = useState({ year: y, month: m - 1 });
  const move = (months: number) => {
    const d = new Date(shown.year, shown.month + months, 1);
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };
  const arrow = (label: string, says: string, months: number) => (
    <Pressable onPress={() => move(months)} accessibilityRole="button" accessibilityLabel={says} style={{ padding: 10 }}>
      <Text style={s.back}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <View style={[s.row, { justifyContent: "space-between", flexWrap: "nowrap" }]}>
        <View style={s.row}>
          {arrow("«", "Year before", -12)}
          {arrow("‹", "Month before", -1)}
        </View>
        <Text style={s.h3}>{`${MONTHS[shown.month]} ${shown.year}`}</Text>
        <View style={s.row}>
          {arrow("›", "Next month", 1)}
          {arrow("»", "Next year", 12)}
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {WEEK.map((d) => (
          <View key={d} style={[s.day, { height: 24 }]}>
            <Text style={s.small}>{d}</Text>
          </View>
        ))}
        {calendar(shown.year, shown.month).map((day, i) => {
          if (!day) return <View key={i} style={s.day} />;
          const on = Boolean(days.from && days.to && day >= days.from && day <= days.to);
          const future = day > today;
          return (
            <Pressable
              key={day}
              disabled={future}
              onPress={() => onDays(pickDay(days, day))}
              accessibilityRole="button"
              accessibilityLabel={day}
              accessibilityState={{ selected: on, disabled: future }}
              style={[s.day, on && { backgroundColor: colors.brand }]}
            >
              <Text style={[on ? s.chipOnText : { color: colors.ink }, future && { color: colors.line }]}>{Number(day.slice(8))}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
