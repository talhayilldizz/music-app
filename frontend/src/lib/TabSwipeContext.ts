import { createContext } from "react";

// Nested horizontal controls can opt out of the parent tab-switching gesture.
export const TabSwipeContext = createContext<(() => void) | undefined>(undefined);
