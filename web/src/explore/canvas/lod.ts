// Level of detail for graph nodes (DS-D§5.2, DS-D§6; DS-R6). Pure: no React, so tests/explore/lod.test.ts can import it.
export type Lod = "card" | "pill" | "dot";
/** Zoom at or above which a node is a full card (DS-R6.1). */
export const CARD_ZOOM = 0.75;
/** Zoom at or above which a node is a pill. Below it a node is a dot. */
export const PILL_ZOOM = 0.4;
export const lodOf = (zoom: number): Lod => (zoom >= CARD_ZOOM ? "card" : zoom >= PILL_ZOOM ? "pill" : "dot");
/**
 * Text sizes in graph units (DS-D§5.2). The node box is 208×58 at every level, so an LOD switch never moves an edge (DS-R6.3).
 * On screen a size is `size × zoom`: at 0.75 the card sizes are 9, 10.5, 9 and 9 px, and the pill title is 9.6 px at 0.40.
 */
export const FONT = { type: 12, title: 14, id: 12, badge: 12, pillTitle: 24 } as const;
/** Smallest on-screen text size DS-R2.2 allows. */
export const MIN_SCREEN_PX = 9;
/** Largest on-screen size of the always-readable label (DS-D§6). */
export const EMPHASIS_LABEL_PX = 14;
export const onScreenPx = (size: number, zoom: number): number => size * zoom;
/** Every text element of the card level, so a test can check each against MIN_SCREEN_PX. */
export const CARD_TEXT_SIZES: readonly number[] = [FONT.type, FONT.title, FONT.id, FONT.badge];
