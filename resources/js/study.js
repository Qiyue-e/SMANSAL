export function summary(courses) {
  const scores = courses.map((c) => c.score).filter((n) => n !== null);
  return {
    final: courses.length > 0 && scores.length === courses.length,
    average: scores.length
      ? scores.reduce((sum, n) => sum + Number(n), 0) / scores.length
      : null,
  };
}
export function percent(lessons) {
  const counted = lessons.filter((l) => l.state === "Terlaksana" && l.status);
  return counted.length
    ? Math.round(
        (100 * counted.filter((l) => l.status === "Hadir").length) /
          counted.length,
      ) + "%"
    : "—";
}
export function shift(date, n) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}
export function monday(date) {
  return shift(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7));
}
