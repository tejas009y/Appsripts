/**
 * Code.gs — Web app entry point. Serves the single-page app defined in
 * Index.html; all business logic lives in the *Module.gs files.
 */

function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Swadraj Agencies — DMP')
    .setFaviconUrl('https://www.google.com/images/icons/product/sheets-32.png')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
