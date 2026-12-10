// Fixed read-only Cypher for the explorer. Values are only ever bound as parameters. Relationship types in paths are fixed in the text.
const PATH_TYPES = "AT|DECLARES|FOR|LABELED_BY|HAS_VERSION|NEXT_VERSION|REGISTERED_BY|LISTS|AFFECTED";
export const EXPLORE_TEMPLATES = {
  ex_node: "MATCH (n) WHERE id(n)=$id RETURN n LIMIT 1",
  ex_search_establishment:
    "MATCH (n:Establishment) WHERE n.duns_s=$q OR n.fei=$q OR toLower(coalesce(n.decrs_name,'')) CONTAINS $ql OR toLower(coalesce(n.declared_name,'')) CONTAINS $ql OR toLower(coalesce(n.address,'')) CONTAINS $ql RETURN n, CASE WHEN n.duns_s=$q THEN 'DUNS' WHEN n.fei=$q THEN 'FEI' WHEN toLower(coalesce(n.decrs_name,'')) CONTAINS $ql OR toLower(coalesce(n.declared_name,'')) CONTAINS $ql THEN 'name' ELSE 'address' END AS matched ORDER BY id(n) LIMIT $lim",
  ex_search_organization:
    "MATCH (n:Organization) WHERE n.duns_s=$q OR toLower(coalesce(n.name,'')) CONTAINS $ql RETURN n, CASE WHEN n.duns_s=$q THEN 'DUNS' ELSE 'name' END AS matched ORDER BY id(n) LIMIT $lim",
  ex_search_product:
    "MATCH (n:Product) WHERE n.ndc_s=$q OR n.ndc_s STARTS WITH $q OR toLower(coalesce(n.name,'')) CONTAINS $ql RETURN n, CASE WHEN n.ndc_s STARTS WITH $q THEN 'NDC' ELSE 'name' END AS matched ORDER BY id(n) LIMIT $lim",
  ex_search_document: "MATCH (n:SPLDocument) WHERE n.setid_s=$q OR ($q <> '' AND size($q) >= 8 AND n.setid_s STARTS WITH $q) RETURN n, 'set ID' AS matched ORDER BY id(n) LIMIT $lim",
  ex_search_labelversion: "MATCH (n:LabelVersion) WHERE n.lvid_s=$q RETURN n, 'label version ID' AS matched ORDER BY id(n) LIMIT $lim",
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
