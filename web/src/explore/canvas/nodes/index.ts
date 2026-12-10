export { EntityNode, type EntityData, type EntityFlowNode } from "./EntityNode";
export { GroupNode, type GroupData, type GroupFlowNode } from "./GroupNode";
export { contexts, cardText, groupText, type NodeContext } from "./content";
import { EntityNode } from "./EntityNode";
import { GroupNode } from "./GroupNode";
export const nodeTypes = { ent: EntityNode, group: GroupNode };
