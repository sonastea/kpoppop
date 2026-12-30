import { DAY } from 'Global.d';

/** 1500 as 1.5K */
export const { format: shortForm } = Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** "1 like" or "1.5K likes" */
export const counted = (count: number, name: string) =>
  `${shortForm(count)} ${name}${count === 1 ? '' : 's'}`;

/** Today, Yesterday, Monday, Dec 17 or Dec 17, 2025. For everything that happened that day. */
export const dayName = (date: string) => {
  const day = DAY(date).startOf('day');
  const today = DAY().startOf('day');
  if (day.isSame(today)) return 'Today';
  if (day.isSame(today.subtract(1, 'day'))) return 'Yesterday';
  if (day.isBefore(today) && day.isAfter(today.subtract(7, 'day'))) return day.format('dddd');
  return day.format(day.isSame(today, 'year') ? 'MMM D' : 'MMM D, YYYY');
};

/** 3:38 PM, Yesterday, Dec 17 or Dec 17, 2025. Leaves out whatever is clear from today's date. */
export const shortDate = (date: string) => {
  const day = DAY(date);
  const now = DAY();
  if (day.isSame(now, 'day')) return day.format('h:mm A');
  if (day.isSame(now.subtract(1, 'day'), 'day')) return 'Yesterday';
  return day.format(day.isSame(now, 'year') ? 'MMM D' : 'MMM D, YYYY');
};
