// Fixed read-only Cypher for the explorer. Values are only ever bound as parameters. Relationship types in paths are fixed in the text.
const PATH_TYPES = "AT|DECLARES|FOR|LABELED_BY|HAS_VERSION|NEXT_VERSION|REGISTERED_BY|LISTS|AFFECTED";
const nxPreview = (label: string): string =>
  `MATCH (n:${label}) WHERE id(n) IN $ids MATCH (n)-[r]-(m) RETURN id(n) AS id, type(r) AS t, id(startNode(r))=id(n) AS out, labels(m)[0] AS l, count(*) AS c ORDER BY id, c DESC, t, out, l LIMIT 48`;
// NX-R3 / NX-D§4 neighbourhood templates. Relationship types of facet templates are fixed in the text; generic ones bind them.
const NX_PAGE = "ORDER BY id(m), id(r) SKIP $skip LIMIT $lim";
const NX_GENERIC_MATCH = "MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-(m) WHERE type(r)=$t AND ((id(startNode(r))=id(n)) = $out) AND $l IN labels(m)";
const NX_EST_AT = "MATCH (e) WHERE id(e)=$id MATCH (e)<-[r:AT]-(d:Declaration)<-[:DECLARES]-(lv:LabelVersion) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) WITH r, d, o WHERE d.operation=$op AND ((o IS NULL AND $lab = -1) OR id(o)=$lab)";
const NX_LV_DECLARES = "MATCH (n) WHERE id(n)=$id MATCH (n)-[r:DECLARES]->(m:Declaration) WHERE m.operation=$op";
const NX_ORG_LABELED = "MATCH (n) WHERE id(n)=$id MATCH (n)<-[r:LABELED_BY]-(m:LabelVersion) WHERE m.is_current=$cur";
const NX_PRODUCT_FOR = "MATCH (n) WHERE id(n)=$id MATCH (n)<-[r:FOR]-(m:Declaration) WHERE m.operation=$op";
export const EXPLORE_TEMPLATES = {
  ex_node: "MATCH (n) WHERE id(n)=$id RETURN n LIMIT 1",
  // Summaries: one sentinel row beyond 40 buckets (LIMIT 41).
  nx_summary_generic:
    "MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-(m) WHERE size($rels)=0 OR type(r) IN $rels RETURN type(r) AS t, id(startNode(r))=id(n) AS out, labels(m)[0] AS l, count(*) AS c ORDER BY c DESC, t, out, l LIMIT 41",
  nx_summary_est_at:
    "MATCH (e) WHERE id(e)=$id MATCH (e)<-[:AT]-(d:Declaration)<-[:DECLARES]-(lv:LabelVersion) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) RETURN d.operation AS op, id(o) AS oid, o.name AS labeler, count(DISTINCT d) AS c ORDER BY c DESC, op, oid LIMIT 41",
  nx_summary_lv_declares: "MATCH (n) WHERE id(n)=$id MATCH (n)-[:DECLARES]->(d:Declaration) RETURN d.operation AS op, count(*) AS c ORDER BY c DESC, op LIMIT 41",
  nx_summary_org_labeled: "MATCH (n) WHERE id(n)=$id MATCH (n)<-[:LABELED_BY]-(lv:LabelVersion) RETURN lv.is_current AS cur, count(*) AS c ORDER BY c DESC, cur LIMIT 41",
  nx_summary_product_for: "MATCH (n) WHERE id(n)=$id MATCH (n)<-[:FOR]-(d:Declaration) RETURN d.operation AS op, count(*) AS c ORDER BY c DESC, op LIMIT 41",
  // Group pages (stable order: member id, then relationship id) and the matching count templates.
  nx_group_generic: `${NX_GENERIC_MATCH} RETURN r, m ${NX_PAGE}`,
  nx_group_est_at: `${NX_EST_AT} RETURN DISTINCT r, d AS m ORDER BY id(m), id(r) SKIP $skip LIMIT $lim`,
  nx_group_lv_declares: `${NX_LV_DECLARES} RETURN r, m ${NX_PAGE}`,
  nx_group_org_labeled: `${NX_ORG_LABELED} RETURN r, m ${NX_PAGE}`,
  nx_group_product_for: `${NX_PRODUCT_FOR} RETURN r, m ${NX_PAGE}`,
  nx_count_generic: `${NX_GENERIC_MATCH} RETURN count(r) AS c`,
  nx_count_est_at: `${NX_EST_AT} RETURN count(DISTINCT r) AS c`,
  nx_count_lv_declares: `${NX_LV_DECLARES} RETURN count(r) AS c`,
  nx_count_org_labeled: `${NX_ORG_LABELED} RETURN count(r) AS c`,
  nx_count_product_for: `${NX_PRODUCT_FOR} RETURN count(r) AS c`,
  // NX-R1 / NX-D§4 search templates. Every parameter is bound; '' means "this match form is not in use".
  nx_search_establishment:
    "MATCH (n:Establishment) WHERE ($duns <> '' AND n.duns_s=$duns) OR ($fei <> '' AND n.fei=$fei) OR ($ql <> '' AND (toLower(coalesce(n.decrs_name,'')) CONTAINS $ql OR toLower(coalesce(n.declared_name,'')) CONTAINS $ql OR toLower(coalesce(n.address,'')) CONTAINS $ql)) RETURN n, CASE WHEN $duns <> '' AND n.duns_s=$duns THEN 'DUNS' WHEN $fei <> '' AND n.fei=$fei THEN 'FEI' WHEN toLower(coalesce(n.decrs_name,'')) CONTAINS $ql OR toLower(coalesce(n.declared_name,'')) CONTAINS $ql THEN 'name' ELSE 'address' END AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_organization:
    "MATCH (n:Organization) WHERE ($duns <> '' AND n.duns_s=$duns) OR ($ql <> '' AND toLower(coalesce(n.name,'')) CONTAINS $ql) RETURN n, CASE WHEN $duns <> '' AND n.duns_s=$duns THEN 'DUNS' ELSE 'name' END AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_product:
    "MATCH (n:Product) WHERE ($ndc <> '' AND n.ndc_s=$ndc) OR ($ql <> '' AND (n.ndc_s STARTS WITH $ql OR toLower(coalesce(n.name,'')) CONTAINS $ql)) RETURN n, CASE WHEN $ndc <> '' AND n.ndc_s=$ndc THEN 'NDC' WHEN $ql <> '' AND n.ndc_s STARTS WITH $ql THEN 'NDC prefix' ELSE 'name' END AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_package: "MATCH (n:Package) WHERE n.ndc_s=$ndc RETURN n, 'package NDC' AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_document:
    "MATCH (n:SPLDocument) WHERE ($setid <> '' AND n.setid_s=$setid) OR ($prefix <> '' AND n.setid_s STARTS WITH $prefix) RETURN n, 'set ID' AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_labelversion: "MATCH (n:LabelVersion) WHERE n.lvid_s=$lvid RETURN n, 'label-version ID' AS matched ORDER BY id(n) LIMIT $lim",
  nx_search_event:
    "MATCH (n:Event) WHERE toLower(coalesce(n.name,'')) CONTAINS $ql OR toLower(coalesce(n.eid_s,'')) CONTAINS $ql RETURN n, CASE WHEN toLower(coalesce(n.eid_s,'')) CONTAINS $ql THEN 'event ID' ELSE 'name' END AS matched ORDER BY id(n) LIMIT $lim",
  // One batched preview per label over the returned hit ids (at most 8): every (type, direction, neighbour) bucket, at most 6 per hit (NX-D§4).
  nx_preview_establishment: nxPreview("Establishment"),
  nx_preview_organization: nxPreview("Organization"),
  nx_preview_product: nxPreview("Product"),
  nx_preview_package: nxPreview("Package"),
  nx_preview_document: nxPreview("SPLDocument"),
  nx_preview_labelversion: nxPreview("LabelVersion"),
  nx_preview_event: nxPreview("Event"),
  ex_degree: "MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-() RETURN type(r) AS t, (id(startNode(r))=id(n)) AS out, count(*) AS c ORDER BY t, out",
  ex_expand:
    "MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-(m) WHERE (size($rels)=0 OR type(r) IN $rels) AND ($dir='any' OR ($dir='out' AND id(startNode(r))=id(n)) OR ($dir='in' AND id(endNode(r))=id(n))) RETURN r, m ORDER BY type(r), CASE WHEN m.operation='manufacture' THEN 0 ELSE 1 END, id(m), id(r) SKIP $skip LIMIT $lim",
  ex_expand_count:
    "MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-() WHERE (size($rels)=0 OR type(r) IN $rels) AND ($dir='any' OR ($dir='out' AND id(startNode(r))=id(n)) OR ($dir='in' AND id(endNode(r))=id(n))) RETURN count(r) AS c",
  ex_path: `MATCH (a) WHERE id(a)=$from MATCH (b) WHERE id(b)=$to MATCH p=shortestPath((a)-[:${PATH_TYPES}*..6]-(b)) RETURN [x IN nodes(p) | x] AS ns, [r IN relationships(p) | r] AS rs`,
  ex_conc_total: "MATCH (e:Establishment)<-[:AT]-(:Declaration {operation:'manufacture'})<-[:DECLARES]-(:LabelVersion {is_current:true}) RETURN count(DISTINCT e) AS c",
  ex_conc_rank:
    "MATCH (e:Establishment)<-[:AT]-(d:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {is_current:true}) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) OPTIONAL MATCH (d)-[:FOR]->(p:Product) WITH e, count(DISTINCT o) AS labelers, count(DISTINCT lv) AS lvs, count(DISTINCT d) AS decls, count(DISTINCT p) AS ndcs OPTIONAL MATCH (e)-[:REGISTERED_BY]->(r:Organization) RETURN e, labelers, lvs, decls, ndcs, r.name AS registrant ORDER BY labelers DESC, ndcs DESC, id(e) SKIP $skip LIMIT $lim",
  ex_site_labelers:
    "MATCH (e:Establishment) WHERE id(e)=$id MATCH (e)<-[:AT]-(d:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {is_current:true}) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) OPTIONAL MATCH (d)-[:FOR]->(p:Product) RETURN o, count(DISTINCT lv) AS lvs, count(DISTINCT p) AS ndcs ORDER BY lvs DESC, id(o) LIMIT $lim",
  // Total for ex_site_labelers (F-03, V2-R3.3): the same match, counting distinct labeler organizations (null labelers are not counted).
  ex_site_labelers_count:
    "MATCH (e:Establishment) WHERE id(e)=$id MATCH (e)<-[:AT]-(d:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {is_current:true}) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) RETURN count(DISTINCT o) AS c",
  ex_temporal_docs:
    "MATCH (doc:SPLDocument)-[:HAS_VERSION]->(lv:LabelVersion) WITH doc, count(lv) AS n WHERE n>1 OPTIONAL MATCH (doc)-[:HAS_VERSION]->(cur:LabelVersion {is_current:true}) OPTIONAL MATCH (cur)-[:LABELED_BY]->(o:Organization) OPTIONAL MATCH (cur)-[:LISTS]->(p:Product) RETURN id(doc) AS docId, doc.setid AS setid, n, o.name AS labeler, min(p.name) AS product ORDER BY setid SKIP $skip LIMIT $lim",
  ex_temporal_versions:
    "MATCH (doc:SPLDocument {setid_s:$setid})-[:HAS_VERSION]->(lv:LabelVersion) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) OPTIONAL MATCH (lv)-[:DECLARES]->(d:Declaration {operation:'manufacture'})-[:AT]->(e:Establishment) OPTIONAL MATCH (d)-[:FOR]->(p:Product) RETURN id(doc) AS docId, id(lv) AS lvId, lv.version AS version, toString(lv.published) AS published, toString(lv.effective) AS effective, lv.is_current AS isCurrent, o.name AS labeler, id(e) AS eid, coalesce(e.decrs_name,e.declared_name) AS ename, e.duns_s AS eduns, count(DISTINCT p) AS ndcs ORDER BY version, eduns LIMIT 500",
} as const;
export type ExploreTemplateId = keyof typeof EXPLORE_TEMPLATES;
