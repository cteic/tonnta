/** Body ERDDAP sends with HTTP 404 when a query window holds no rows, saved verbatim. */
export const ERDDAP_NO_ROWS_404 = `Error {
    code=404;
    message="Not Found: Your query produced no matching results. (nRows = 0)";
}
`;
