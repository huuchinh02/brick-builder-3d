// Browser shim delegating all pure logic to js/packer-core.js (Single Source of Truth)
// PARITY NOTE: Do NOT duplicate validation/packing logic here; edit js/packer-core.js instead,
// then run `npm run sync:skill` and `npm run test:parity`.

var __BRICK_PACKER_CORE__ = createBrickPackerCore(
  (typeof window !== "undefined" && window.BRICK_CATALOG_DATA) || {
    colors: typeof COLORS !== "undefined" ? COLORS : {},
    sizeColors: typeof SIZE_COLORS !== "undefined" ? SIZE_COLORS : {},
    catalog: typeof CATALOG !== "undefined" ? CATALOG : {},
    defaultInventory: {}
  },
  {
    getInventory: () => (typeof inventory !== "undefined" ? inventory : {}),
    getPayload: () => (typeof payload !== "undefined" ? payload : null),
    getVariantBShifts: () => (typeof variantBShifts !== "undefined" ? variantBShifts : {}),
    getPackedResult: () => (typeof packedResult !== "undefined" ? packedResult : null)
  }
);

var toInt = __BRICK_PACKER_CORE__.toInt;
var hexToRgb = __BRICK_PACKER_CORE__.hexToRgb;
var getLuma = __BRICK_PACKER_CORE__.getLuma;
var isDarkBrick = __BRICK_PACKER_CORE__.isDarkBrick;
var isLightBrick = __BRICK_PACKER_CORE__.isLightBrick;
var mixWithWhite = __BRICK_PACKER_CORE__.mixWithWhite;
var shadeHex = __BRICK_PACKER_CORE__.shadeHex;
var brickFaceColor = __BRICK_PACKER_CORE__.brickFaceColor;
var isFiniteNumber = __BRICK_PACKER_CORE__.isFiniteNumber;
var validatePayload = __BRICK_PACKER_CORE__.validatePayload;
var isValidPayloadObj = __BRICK_PACKER_CORE__.isValidPayloadObj;
var snapColorForType = __BRICK_PACKER_CORE__.snapColorForType;
var getInjectiveDerangements = __BRICK_PACKER_CORE__.getInjectiveDerangements;
var buildVariantBData = __BRICK_PACKER_CORE__.buildVariantBData;
var getLayerDominantOrient = __BRICK_PACKER_CORE__.getLayerDominantOrient;
var computeInterlockStats = __BRICK_PACKER_CORE__.computeInterlockStats;
var computeConnectivity = __BRICK_PACKER_CORE__.computeConnectivity;
var normalizeChassisWheels = __BRICK_PACKER_CORE__.normalizeChassisWheels;
var getChassisClearanceCells = __BRICK_PACKER_CORE__.getChassisClearanceCells;
var countChassisWheels = __BRICK_PACKER_CORE__.countChassisWheels;
var packLevelOnce = __BRICK_PACKER_CORE__.packLevelOnce;
var packLevel = __BRICK_PACKER_CORE__.packLevel;
var hasLinkFailure = __BRICK_PACKER_CORE__.hasLinkFailure;
var groupPrunedItems = __BRICK_PACKER_CORE__.groupPrunedItems;
var buildFixPrompt = __BRICK_PACKER_CORE__.buildFixPrompt;
var auditActiveBricks = __BRICK_PACKER_CORE__.auditActiveBricks;
var collectErrorCodes = __BRICK_PACKER_CORE__.collectErrorCodes;
var checkPayloadJson = __BRICK_PACKER_CORE__.checkPayloadJson;
