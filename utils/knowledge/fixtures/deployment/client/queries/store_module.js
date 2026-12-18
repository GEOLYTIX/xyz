// A module query template. The workspace check loads its source but does
// not import it; the XYZ API imports it when the query is requested.
export default (params) => `SELECT count(*) FROM ${params.table}`;
