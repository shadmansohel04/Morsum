const MONTHS = [
  { short: "JAN", long: "JANUARY", title: "January", days: 31 },
  { short: "FEB", long: "FEBRUARY", title: "February", days: 28 },
  { short: "MAR", long: "MARCH", title: "March", days: 31 },
  { short: "APR", long: "APRIL", title: "April", days: 30 },
  { short: "MAY", long: "MAY", title: "May", days: 31 },
  { short: "JUN", long: "JUNE", title: "June", days: 30 },
  { short: "JUL", long: "JULY", title: "July", days: 31 },
  { short: "AUG", long: "AUGUST", title: "August", days: 31 },
  { short: "SEP", long: "SEPTEMBER", title: "September", days: 30 },
  { short: "OCT", long: "OCTOBER", title: "October", days: 31 },
  { short: "NOV", long: "NOVEMBER", title: "November", days: 30 },
  { short: "DEC", long: "DECEMBER", title: "December", days: 31 },
];

export const getDaysInMonth = (month, year) => {
  if (!month) return 31;
  const data = MONTHS.find((m) => m.short === String(month).toUpperCase());
  if (!data) return 31;
  if (data.short === "FEB") {
    const y = Number(year);
    if (!Number.isNaN(y) && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) {
      return 29;
    }
  }
  return data.days;
};

export const format = (month, year, days) => {
  if (!month) return "UNKNOWN";
  const data = MONTHS.find((m) => m.short === String(month).toUpperCase());
  if (!data) return "UNKNOWN";
  const totalDays = getDaysInMonth(month, year);
  return `${data.long} ${year}: ${days}/${totalDays} DAYS CAPTURED`;
};

export const oneMonthFormat = (month, year) => {
  if (!month) return "UNKNOWN";
  const data = MONTHS.find((m) => m.short === String(month).toUpperCase());
  return data ? `${data.title} ${year}` : "UNKNOWN";
};