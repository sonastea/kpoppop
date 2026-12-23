/** 1500 as 1.5K */
export const { format: shortForm } = Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
