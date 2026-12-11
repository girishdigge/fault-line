export { RelEdge, type RelData, type RelFlowEdge } from "./RelEdge";
export { ConnectorEdge, type ConnectorData, type ConnectorFlowEdge } from "./ConnectorEdge";
export { edgeLabelVisible, edgeWidth, LABEL_EDGE_LIMIT, connectorText, connectorAriaLabel, relAriaLabel } from "./labels";
import { ConnectorEdge } from "./ConnectorEdge";
import { RelEdge } from "./RelEdge";
export const edgeTypes = { rel: RelEdge, connector: ConnectorEdge };
