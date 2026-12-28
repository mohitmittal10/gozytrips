// Runtime constants for The Lab module

export const theLabSteps = [
  { id: 1, key: "destinations", label: "Destinations", fields: ["startingLocation", "destinations", "endingLocation"] as const },
  { id: 2, key: "dates", label: "Dates", fields: ["startDate", "endDate"] as const },
  { id: 3, key: "daywise", label: "Day-wise Plan", fields: ["daywiseDestinations"] as const },
  { id: 4, key: "preferences", label: "Preferences", fields: ["tripType", "mealPlan", "mustInclude", "avoid", "leisureTime", "leisureDay", "travelTimePreference"] as const },
  { id: 5, key: "stays", label: "Stay Options", fields: ["hotels"] as const },
  { id: 6, key: "review", label: "Review & Confirm", fields: [] as const },
];

export const REVIEW_STEP_INDEX = theLabSteps.length - 1;


export const loadingTexts = [
  "Analyzing your preferences...",
  "Finding the best flights...",
  "Selecting premium hotels...",
  "Curating local experiences...",
  "Optimizing travel routes...",
  "Crafting your perfect itinerary...",
];

