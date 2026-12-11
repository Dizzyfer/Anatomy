// ===================== the engineers' chart: the earlier flights =====================
// The 23 flights before, by launch temperature (°F) and how many of the six field-joint O-rings showed heat damage
// (erosion or gas getting by). Presidential Commission on the Space Shuttle Challenger Accident, vol. 1, pp. 129 to
// 131 (the table as tabulated in Risk Analysis of the Space Shuttle, J. Am. Stat. Assoc., 1989). Two are named on the page: 51-C, the coldest
// before, and 61-A, a warm one that still showed damage.
const FLIGHTS = [
  [53, 2, "51-C"], [57, 1], [58, 1], [63, 1], [66, 0], [67, 0], [67, 0], [67, 0], [68, 0], [69, 0], [70, 0], [70, 0],
  [70, 1], [70, 1], [72, 0], [73, 0], [75, 0], [75, 2, "61-A"], [76, 0], [76, 0], [78, 0], [79, 0], [81, 0],
].map(([tempF, damage, flight]) => ({ tempF, damage, flight: flight || null }));
