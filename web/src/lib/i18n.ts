import type {
  AppLang,
  LiveAlertType,
  QueueStatus,
  TransportType,
  UserTier,
  WeatherTag,
} from "./types";
import { toEthiopianDateTime } from "./ethiopian-calendar";

export type { AppLang };

export interface UiStrings {
  appName: string;
  fromPlaceholder: string;
  toPlaceholder: string;
  searchRoute: string;
  clearCorridor: string;
  swapRoute: string;
  nearMe: string;
  searchThisArea: string;
  pinSpot: string;
  pinShort: string;
  signIn: string;
  boardingSpots: string;
  nearbySpots: string;
  allNearbySpots: string;
  backToList: string;
  noSpotsTitle: string;
  noSpotsBody: string;
  pinASpotHere: string;
  fareLabel: string;
  fareNotSet: string;
  distanceLabel: string;
  onMapLabel: string;
  confirmedLabel: string;
  confirmedAgo: (rel: string) => string;
  awayLabel: (dist: string) => string;
  activeLabel: string;
  wellLitNight: string;
  like: string;
  wrong: string;
  stillHere: string;
  ownSpotNote: string;
  followUser: (username: string) => string;
  following: string;
  followRoute: string;
  followingCorridor: string;
  postLiveAlert: string;
  shareSpot: string;
  copiedShare: string;
  corridorFare: string;
  surgeWatch: string;
  samplesLabel: (n: number) => string;
  suggestedTransfers: (from: string, to: string) => string;
  transferAt: (hub: string) => string;
  leg1: string;
  leg2: string;
  viewLabel: string;
  filters: {
    all: string;
    minibus: string;
    anbessa_bus: string;
    sheger_bus: string;
    bajaj: string;
    lada: string;
    light_rail: string;
    intercity_bus: string;
    ride: string;
    feres: string;
    yango: string;
    ride_spot: string;
    live_alert: string;
  };
  transport: Record<TransportType, { label: string; shortLabel: string }>;
  alerts: Record<LiveAlertType, { label: string; detail: string }>;
  tiers: Record<UserTier, string>;
  // City picker
  cityLabel: string;
  selectCity: string;
  searchCitiesPlaceholder: string;
  nearestCityBadge: string;
  allEthiopiaCities: string;
  noCitiesMatch: string;
  // GPS onboarding prompt
  pinHereQuestion: string;
  pinHereYes: string;
  pinHereDismiss: string;
  // Quick Post Modal
  quickPostTitle: string;
  standingSpot: string;
  liveAlert90m: string;
  alertStatus: string;
  detectedLocation: string;
  useGps: string;
  pickOnMap: string;
  locatingGps: string;
  gpsLocked: string;
  gpsDenied: string;
  gpsUnavailable: string;
  fromLabel: string;
  toLabel: string;
  landmarkLabel: string;
  landmarkPlaceholder: string;
  transportTypeLabel: string;
  minFareEtb: string;
  maxFareEtb: string;
  postingSpot: string;
  publishLiveAlert: string;
  publishBoardingSpot: string;
  errMissingFromTo: string;
  errMissingLandmark: string;
  errPostFailed: string;
  tapMapHint: string;
  cancel: string;
  // Auth, Profile & Settings
  quickSignInTitle: string;
  quickSignInBody: string;
  usernameLabel: string;
  passphraseLabel: string;
  passphraseHint: string;
  passphraseMinLen: string;
  displayNameLabel: string;
  homeCityLabel: string;
  autoDetectedCity: (city: string) => string;
  continueAsCommuter: string;
  savingHandle: string;
  signOut: string;
  spotsStat: string;
  confirmedStat: string;
  followersStat: string;
  trustLabel: (score: number) => string;
  errInvalidUsername: string;
  errClaimUsername: string;
  // Settings & Utilities
  settingsTitle: string;
  languageLabel: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  ethCalendarLabel: string;
  onLabel: string;
  offLabel: string;
  pushAlertsLabel: string;
  enableAlerts: string;
  alertsEnabled: string;
  alertsBlocked: string;
  installApp: string;
  androidApk: string;
  apkChecking: string;
  apkNotReady: string;
  apkDownloading: (ver: string) => string;
  // Notifications Drawer
  updatesTitle: string;
  markRead: string;
  signInUpdatesTitle: string;
  signInUpdatesBody: string;
  pickUsernameBtn: string;
  noUpdatesTitle: string;
  noUpdatesBody: string;
  unreadBadge: string;
  // Chat Drawer
  cityChatTitle: (cityName: string) => string;
  chatTtlNote: string;
  chatPlaceholder: (cityName: string) => string;
  sendMessage: string;
  sending: string;
  noChatMessages: string;
  signInToChat: string;
  refresh: string;
  // Map unavailable
  mapUnavailableTitle: string;
  mapUnavailableBody: string;
  // General errors & toasts
  errLoadPins: string;
  errReactFailed: string;
  errFollowFailed: string;
  errMarkRead: string;
  errSpotExpired: string;
  centeredGps: string;
  spotPublished: string;
  alertPublished: string;
  confirmedActive: string;
  signInToConfirm: string;
  signInToPin: string;
  // Phase 3: Queue, Fare Check, Weather, Photo, Landmarks, Commutes, History
  queueLabel: string;
  updateQueueLabel: string;
  queueStatuses: Record<QueueStatus, string>;
  fareCheckLabel: string;
  fairLabel: string;
  overpricedLabel: string;
  communityMedianLabel: string;
  weatherLabel: string;
  weatherTags: Record<WeatherTag, string>;
  photoLabel: string;
  addPhotoLabel: string;
  removePhotoLabel: string;
  photoCompressing: string;
  landmarkTagsLabel: string;
  customTagPlaceholder: string;
  addTagLabel: string;
  presetLandmarkTags: string[];
  savedCommutesLabel: string;
  saveCommuteLabel: string;
  commuteLabelPlaceholder: string;
  homeLabel: string;
  workLabel: string;
  recentPostsLabel: string;
  noRecentPosts: string;
  // Profile UI
  commuterProfile: string;
  preferencesSubtitle: string;
  applicationTitle: string;
  applicationSubtitle: string;
  darkThemeLabel: string;
  doneLabel: string;
  downloadApkBtn: string;
  pinsStat: string;
  likesStat: string;
}

const EN_STRINGS: UiStrings = {
  appName: "GuzoPin",
  fromPlaceholder: "From (e.g. Megenagna)",
  toPlaceholder: "To (e.g. Bole)",
  searchRoute: "Search route",
  clearCorridor: "Clear corridor",
  swapRoute: "Swap From and To",
  nearMe: "Near Me",
  searchThisArea: "Search this area",
  pinSpot: "Pin Spot",
  pinShort: "Pin",
  signIn: "Sign in",
  boardingSpots: "Boarding spots",
  nearbySpots: "Nearby spots",
  allNearbySpots: "All nearby spots",
  backToList: "Back to list",
  noSpotsTitle: "No boarding spots found in this area",
  noSpotsBody: "Try clearing your corridor filter or pin the boarding spot you use here.",
  pinASpotHere: "Pin a spot here",
  fareLabel: "Fare",
  fareNotSet: "Not set",
  distanceLabel: "Distance",
  onMapLabel: "On map",
  confirmedLabel: "Confirmed",
  confirmedAgo: (rel) => `Confirmed ${rel}`,
  awayLabel: (dist) => `${dist} away`,
  activeLabel: "Active:",
  wellLitNight: "Well-lit night",
  like: "Like",
  wrong: "Wrong",
  stillHere: "Still here",
  ownSpotNote: "You posted this spot. Other commuters can confirm it.",
  followUser: (u) => `Follow @${u}`,
  following: "Following",
  followRoute: "Follow route",
  followingCorridor: "Following corridor",
  postLiveAlert: "Post live alert",
  shareSpot: "Share",
  copiedShare: "Route snippet copied to clipboard",
  corridorFare: "Corridor fare",
  surgeWatch: "Surge",
  samplesLabel: (n) => `${n} reports`,
  suggestedTransfers: (from, to) => `Suggested 2-hop transfers (${from} to ${to})`,
  transferAt: (hub) => `Transfer at ${hub}`,
  leg1: "Leg 1",
  leg2: "Leg 2",
  viewLabel: "View",
  filters: {
    all: "All",
    minibus: "Minibus",
    anbessa_bus: "Anbessa",
    sheger_bus: "Sheger",
    bajaj: "Bajaj",
    lada: "Lada",
    light_rail: "Light Rail",
    intercity_bus: "Intercity",
    ride: "RIDE",
    feres: "Feres",
    yango: "Yango",
    ride_spot: "Ride Spot",
    live_alert: "Live Alerts",
  },
  transport: {
    minibus: { label: "Minibus", shortLabel: "Minibus" },
    anbessa_bus: { label: "Anbessa Bus", shortLabel: "Anbessa" },
    sheger_bus: { label: "Sheger Bus", shortLabel: "Sheger" },
    bajaj: { label: "Bajaj", shortLabel: "Bajaj" },
    lada: { label: "Lada Taxi", shortLabel: "Lada" },
    light_rail: { label: "Light Rail", shortLabel: "Rail" },
    ride: { label: "RIDE", shortLabel: "RIDE" },
    feres: { label: "Feres", shortLabel: "Feres" },
    yango: { label: "Yango", shortLabel: "Yango" },
    ride_spot: { label: "Ride Spot", shortLabel: "Ride" },
    intercity_bus: { label: "Intercity Bus", shortLabel: "Intercity" },
  },
  alerts: {
    long_queue: { label: "Long queue", detail: "30m+ line right now" },
    no_taxis: { label: "No taxis", detail: "No taxis available here" },
    fast_moving: { label: "Fast moving", detail: "Empty taxis, instant boarding" },
    roadblock_detour: { label: "Roadblock / Detour", detail: "Moved 100m due to roadblock" },
    fare_surge: { label: "Fare surge", detail: "Higher fare right now" },
  },
  tiers: {
    "New Commuter": "New Commuter",
    Regular: "Regular",
    "Trusted Guide": "Trusted Guide",
    "City Navigator": "City Navigator",
  },
  cityLabel: "City",
  selectCity: "Select Ethiopian city",
  searchCitiesPlaceholder: "Search 21 cities...",
  nearestCityBadge: "Nearest",
  allEthiopiaCities: "21 Ethiopian cities",
  noCitiesMatch: "No matching city found.",
  pinHereQuestion: "Want to pin a taxi spot right here?",
  pinHereYes: "Yes",
  pinHereDismiss: "Dismiss",
  quickPostTitle: "Pin a transit spot",
  standingSpot: "Standing spot",
  liveAlert90m: "Live alert (90m)",
  alertStatus: "Alert status",
  detectedLocation: "Confirmed location",
  useGps: "Use GPS",
  pickOnMap: "Pick on map",
  locatingGps: "Locating...",
  gpsLocked: "GPS locked",
  gpsDenied: "Location permission denied",
  gpsUnavailable: "GPS unavailable on this browser",
  fromLabel: "From",
  toLabel: "To",
  landmarkLabel: "Exact landmark hint",
  landmarkPlaceholder: "e.g. Behind Total gas station, next to CBE",
  transportTypeLabel: "Transport type",
  minFareEtb: "Min fare (ETB)",
  maxFareEtb: "Max fare (ETB)",
  postingSpot: "Posting spot...",
  publishLiveAlert: "Publish live alert",
  publishBoardingSpot: "Publish boarding spot",
  errMissingFromTo: "Enter both From and To places.",
  errMissingLandmark: "Add a short landmark hint (e.g. Behind Total station).",
  errPostFailed: "Could not post spot.",
  tapMapHint: "Tap anywhere on the map to set the boarding spot location",
  cancel: "Cancel",
  quickSignInTitle: "Quick commuter sign-in",
  quickSignInBody: "Pick a @username and passphrase to pin boarding spots, confirm queues, and join city chat. New usernames set a passphrase; returning commuters log back in with it.",
  usernameLabel: "Username",
  passphraseLabel: "Passphrase",
  passphraseHint: "New username sets this passphrase; returning username logs back in with it.",
  passphraseMinLen: "Passphrase must be at least 4 characters.",
  displayNameLabel: "Display name (optional)",
  homeCityLabel: "City",
  autoDetectedCity: (c) => `Detected via GPS: ${c}`,
  continueAsCommuter: "Continue as commuter",
  savingHandle: "Saving handle...",
  signOut: "Switch account / Sign out",
  spotsStat: "Spots",
  confirmedStat: "Confirmed",
  followersStat: "Followers",
  trustLabel: (score) => `Trust ${score}`,
  errInvalidUsername: "Username must be 3 to 24 characters using letters, numbers, or underscores.",
  errClaimUsername: "Could not claim this username. Try another.",
  settingsTitle: "Preferences",
  languageLabel: "Language",
  themeLabel: "Theme",
  themeLight: "Light",
  themeDark: "Dark",
  ethCalendarLabel: "Ethiopian Calendar",
  onLabel: "On",
  offLabel: "Off",
  pushAlertsLabel: "Live Alerts",
  enableAlerts: "Enable push alerts",
  alertsEnabled: "Push alerts enabled",
  alertsBlocked: "Blocked in browser",
  installApp: "Install App",
  androidApk: "Android APK",
  apkChecking: "Checking APK release...",
  apkNotReady: "Android APK is not uploaded on this server yet.",
  apkDownloading: (ver) => `Downloading GuzoPin v${ver} APK`,
  updatesTitle: "Updates",
  markRead: "Mark read",
  signInUpdatesTitle: "Sign in to get corridor updates",
  signInUpdatesBody: "Follow commuters or routes to receive instant spot alerts.",
  pickUsernameBtn: "Pick @username",
  noUpdatesTitle: "No updates yet",
  noUpdatesBody: "Follow a route or trusted commuter from any pin to see their new spots here.",
  unreadBadge: "Unread",
  cityChatTitle: (cityName) => `#${cityName} Chat`,
  chatTtlNote: "Live commuter messages auto-expire after 24 hours.",
  chatPlaceholder: (cityName) => `Share a live update in ${cityName}...`,
  sendMessage: "Send",
  sending: "Sending...",
  noChatMessages: "No live messages in this city yet. Start the thread.",
  signInToChat: "Sign in with @username to post in city chat.",
  refresh: "Refresh",
  mapUnavailableTitle: "Map tiles unavailable — list mode active",
  mapUnavailableBody: "You can still search corridors, confirm spots, and post pins from the side panel.",
  errLoadPins: "Could not load transit spots.",
  errReactFailed: "Could not save reaction.",
  errFollowFailed: "Could not update follow.",
  errMarkRead: "Could not mark notifications read.",
  errSpotExpired: "This spot may have expired or been removed.",
  centeredGps: "Centered on your GPS location",
  spotPublished: "Boarding spot published",
  alertPublished: "Live alert published",
  confirmedActive: "Confirmed spot is active",
  signInToConfirm: "Pick a @username to confirm spots.",
  signInToPin: "Pick a @username to pin a spot.",
  queueLabel: "Queue",
  updateQueueLabel: "Update live queue",
  queueStatuses: {
    no_line: "No line",
    moving: "Moving",
    long_queue: "Long queue",
    no_taxis: "No taxis",
  },
  fareCheckLabel: "Fare check",
  fairLabel: "Fair",
  overpricedLabel: "Overpriced",
  communityMedianLabel: "Community median",
  weatherLabel: "Conditions",
  weatherTags: {
    normal: "Normal",
    night: "Night",
    rain: "Rain",
  },
  photoLabel: "Pickup spot photo (optional)",
  addPhotoLabel: "Add photo",
  removePhotoLabel: "Remove",
  photoCompressing: "Optimizing...",
  landmarkTagsLabel: "Landmark tags (up to 4)",
  customTagPlaceholder: "Custom tag...",
  addTagLabel: "Add",
  presetLandmarkTags: [
    "Under bridge",
    "Blue kiosk",
    "Gas station",
    "Roundabout",
  ],
  savedCommutesLabel: "Saved commutes",
  saveCommuteLabel: "Save route",
  commuteLabelPlaceholder: "Label (e.g. Home)",
  homeLabel: "Home",
  workLabel: "Work",
  recentPostsLabel: "Post History",
  noRecentPosts: "No spots posted yet.",
  commuterProfile: "Commuter Profile",
  preferencesSubtitle: "Customize your experience",
  applicationTitle: "Application",
  applicationSubtitle: "App configuration",
  darkThemeLabel: "Dark Theme",
  doneLabel: "Done",
  downloadApkBtn: "Download APK",
  pinsStat: "pins",
  likesStat: "likes",
};

const AM_STRINGS: UiStrings = {
  appName: "ጉዞፒን",
  fromPlaceholder: "መነሻ (ለምሳሌ መገናኛ)",
  toPlaceholder: "መድረሻ (ለምሳሌ ቦሌ)",
  searchRoute: "መስመር ፈልግ",
  clearCorridor: "መስመር አጽዳ",
  swapRoute: "መነሻና መድረሻ ቀያይር",
  nearMe: "አቅራቢያዬ",
  searchThisArea: "ይህን አካባቢ ፈልግ",
  pinSpot: "ቦታ አስቀምጥ",
  pinShort: "ፒን",
  signIn: "ግባ",
  boardingSpots: "የመሳፈሪያ ቦታዎች",
  nearbySpots: "በአቅራቢያ ያሉ ቦታዎች",
  allNearbySpots: "ሁሉም በአቅራቢያ ያሉ",
  backToList: "ወደ ዝርዝር ተመለስ",
  noSpotsTitle: "በዚህ አካባቢ የመሳፈሪያ ቦታ አልተገኘም",
  noSpotsBody: "የመስመር ማጣሪያውን ያጽዱ ወይም የሚጠቀሙበትን የታክሲ ቦታ እዚህ ያስቀምጡ።",
  pinASpotHere: "እዚህ ቦታ አስቀምጥ",
  fareLabel: "ታሪፍ",
  fareNotSet: "አልተገለጸም",
  distanceLabel: "ርቀት",
  onMapLabel: "በካርታ ላይ",
  confirmedLabel: "የተረጋገጠ",
  confirmedAgo: (rel) => `የተረጋገጠ ${rel}`,
  awayLabel: (dist) => `${dist} ርቀት`,
  activeLabel: "ንቁ ሰዓት:",
  wellLitNight: "በሌሊት ብርሃን ያለው",
  like: "ትክክል",
  wrong: "ስህተት",
  stillHere: "አሁንም አለ",
  ownSpotNote: "ይህን ቦታ ያስቀመጡት እርስዎ ነዎት። ሌሎች ተጓዦች ሊያረጋግጡት ይችላሉ።",
  followUser: (u) => `@${u}ን ተከተል`,
  following: "በመከተል ላይ",
  followRoute: "መስመሩን ተከተል",
  followingCorridor: "መስመሩን በመከተል ላይ",
  postLiveAlert: "ቀጥታ ማስጠንቀቂያ",
  shareSpot: "አጋራ",
  copiedShare: "የመስመር መረጃው ተቀድቷል",
  corridorFare: "የመስመር ታሪፍ",
  surgeWatch: "ጭማሪ",
  samplesLabel: (n) => `${n} ሪፖርቶች`,
  suggestedTransfers: (from, to) => `የ2-መስመር መቀየሪያ (${from} ወደ ${to})`,
  transferAt: (hub) => `መቀየሪያ: ${hub}`,
  leg1: "ክፍል 1",
  leg2: "ክፍል 2",
  viewLabel: "ተመልከት",
  filters: {
    all: "ሁሉም",
    minibus: "ሚኒባስ",
    anbessa_bus: "አንበሳ",
    sheger_bus: "ሸገር",
    bajaj: "ባጃጅ",
    lada: "ላዳ",
    light_rail: "ቀላል ባቡር",
    intercity_bus: "ሀገር አቋራጭ",
    ride: "ራይድ",
    feres: "ፈረስ",
    yango: "ያንጎ",
    ride_spot: "ራይድ መቆሚያ",
    live_alert: "ቀጥታ መረጃ",
  },
  transport: {
    minibus: { label: "ሚኒባስ", shortLabel: "ሚኒባስ" },
    anbessa_bus: { label: "አንበሳ አውቶቡስ", shortLabel: "አንበሳ" },
    sheger_bus: { label: "ሸገር አውቶቡስ", shortLabel: "ሸገር" },
    bajaj: { label: "ባጃጅ", shortLabel: "ባጃጅ" },
    lada: { label: "ላዳ ታክሲ", shortLabel: "ላዳ" },
    light_rail: { label: "ቀላል ባቡር", shortLabel: "ባቡር" },
    ride: { label: "ራይድ", shortLabel: "ራይድ" },
    feres: { label: "ፈረስ", shortLabel: "ፈረስ" },
    yango: { label: "ያንጎ", shortLabel: "ያንጎ" },
    ride_spot: { label: "ራይድ መቆሚያ", shortLabel: "ራይድ" },
    intercity_bus: { label: "ሀገር አቋራጭ ባስ", shortLabel: "ሀገር አቋራጭ" },
  },
  alerts: {
    long_queue: { label: "ረጅም ሰልፍ", detail: "ከ30 ደቂቃ በላይ ሰልፍ አለ" },
    no_taxis: { label: "ታክሲ የለም", detail: "በአሁኑ ሰዓት ታክሲ የለም" },
    fast_moving: { label: "ፈጣን እንቅስቃሴ", detail: "ባዶ ታክሲዎች ወዲያው ይገኛሉ" },
    roadblock_detour: { label: "መንገድ ተዘግቷል", detail: "በመንገድ መዘጋት ምክንያት ተቀይሯል" },
    fare_surge: { label: "የታሪፍ ጭማሪ", detail: "በአሁኑ ሰዓት ከፍ ያለ ታሪፍ" },
  },
  tiers: {
    "New Commuter": "አዲስ ተጓዥ",
    Regular: "መደበኛ",
    "Trusted Guide": "ታማኝ መሪ",
    "City Navigator": "የከተማ መሪ",
  },
  cityLabel: "ከተማ",
  selectCity: "የኢትዮጵያ ከተማ ይምረጡ",
  searchCitiesPlaceholder: "21 ከተሞችን ይፈልጉ...",
  nearestCityBadge: "ቅርብ",
  allEthiopiaCities: "21 የኢትዮጵያ ከተሞች",
  noCitiesMatch: "ተዛማጅ ከተማ አልተገኘም።",
  pinHereQuestion: "እዚሁ ያለ የታክሲ መቆሚያ ማስቀመጥ ይፈልጋሉ?",
  pinHereYes: "አዎ",
  pinHereDismiss: "ዝጋ",
  quickPostTitle: "የመሳፈሪያ ቦታ አስቀምጥ",
  standingSpot: "ቋሚ መቆሚያ",
  liveAlert90m: "ቀጥታ ማስጠንቀቂያ (90ደ)",
  alertStatus: "የማስጠንቀቂያ ሁኔታ",
  detectedLocation: "የተረጋገጠ ቦታ",
  useGps: "GPS ተጠቀም",
  pickOnMap: "በካርታ ምረጥ",
  locatingGps: "በመፈለግ ላይ...",
  gpsLocked: "GPS ተገኝቷል",
  gpsDenied: "የአካባቢ ፈቃድ ተከልክሏል",
  gpsUnavailable: "በዚህ አሳሽ GPS አይሰራም",
  fromLabel: "መነሻ",
  toLabel: "መድረሻ",
  landmarkLabel: "ትክክለኛ ምልክት",
  landmarkPlaceholder: "ለምሳሌ ከቶታል ነዳጅ ማደያ ጀርባ",
  transportTypeLabel: "የትራንስፖርት ዓይነት",
  minFareEtb: "ዝቅተኛ ታሪፍ (ብር)",
  maxFareEtb: "ከፍተኛ ታሪፍ (ብር)",
  postingSpot: "በመላክ ላይ...",
  publishLiveAlert: "ቀጥታ ማስጠንቀቂያ አትም",
  publishBoardingSpot: "መሳፈሪያ ቦታ አትም",
  errMissingFromTo: "መነሻና መድረሻ ቦታዎችን ያስገቡ።",
  errMissingLandmark: "አጭር የአካባቢ ምልክት ያክሉ።",
  errPostFailed: "ቦታውን መላክ አልተቻለም።",
  tapMapHint: "የመሳፈሪያ ቦታውን ለመምረጥ ካርታው ላይ ይንኩ",
  cancel: "ሰርዝ",
  quickSignInTitle: "ፈጣን የተጓዥ መግቢያ",
  quickSignInBody: "ቦታ ለማስቀመጥ፣ ሰልፍ ለማረጋገጥ እና በከተማ ውይይት ለመሳተፍ @username እና የይለፍ ቃል ይምረጡ። አዲስ ስም የይለፍ ቃል ያስቀምጣል፤ ነባር ተጓዦች በዚያው ይመለሳሉ።",
  usernameLabel: "መጠሪያ ስም",
  passphraseLabel: "የይለፍ ቃል",
  passphraseHint: "አዲስ መጠሪያ ስም የይለፍ ቃል ያስቀምጣል፤ ነባር ስም በዚያው ተመልሶ ይገባል።",
  passphraseMinLen: "የይለፍ ቃል ቢያንስ 4 ቁምፊዎች መሆን አለበት።",
  displayNameLabel: "የሚታይ ስም (አማራጭ)",
  homeCityLabel: "ከተማ",
  autoDetectedCity: (c) => `በGPS የተገኘ: ${c}`,
  continueAsCommuter: "ቀጥል",
  savingHandle: "በማስቀመጥ ላይ...",
  signOut: "መለያ ቀይር / ውጣ",
  spotsStat: "ቦታዎች",
  confirmedStat: "የተረጋገጡ",
  followersStat: "ተከታዮች",
  trustLabel: (score) => `ታማኝነት ${score}`,
  errInvalidUsername: "መጠሪያ ስም ከ3 እስከ 24 ፊደላት፣ ቁጥሮች ወይም _ መሆን አለበት።",
  errClaimUsername: "ይህን ስም መያዝ አልተቻለም። ሌላ ይሞክሩ።",
  settingsTitle: "ምርጫዎች",
  languageLabel: "ቋንቋ",
  themeLabel: "ገጽታ",
  themeLight: "ብሩህ",
  themeDark: "ጨለማ",
  ethCalendarLabel: "የኢትዮጵያ ቀን አቆጣጠር",
  onLabel: "በርቷል",
  offLabel: "ጠፍቷል",
  pushAlertsLabel: "ቀጥታ ማሳወቂያ",
  enableAlerts: "ማሳወቂያ ፍቀድ",
  alertsEnabled: "ማሳወቂያ በርቷል",
  alertsBlocked: "በአሳሽ ተከልክሏል",
  installApp: "መተግበሪያ ጫን",
  androidApk: "አንድሮይድ APK",
  apkChecking: "የAPK ስሪት በመፈተሽ ላይ...",
  apkNotReady: "የአንድሮይድ APK ገና በዚህ ሰርቨር ላይ አልተጫነም።",
  apkDownloading: (ver) => `ጉዞፒን v${ver} APK በማውረድ ላይ`,
  updatesTitle: "ማሳወቂያዎች",
  markRead: "ተነቧል",
  signInUpdatesTitle: "የመስመር ማሳወቂያ ለማግኘት ይግቡ",
  signInUpdatesBody: "አዳዲስ የመሳፈሪያ ቦታዎችን ለማየት ተጓዦችን ወይም መስመሮችን ይከተሉ።",
  pickUsernameBtn: "@username ይምረጡ",
  noUpdatesTitle: "እስካሁን ምንም ማሳወቂያ የለም",
  noUpdatesBody: "አዳዲስ መረጃዎችን ለማየት መስመር ወይም ታማኝ ተጓዥ ይከተሉ።",
  unreadBadge: "ያልተነበበ",
  cityChatTitle: (cityName) => `#${cityName} ውይይት`,
  chatTtlNote: "መልዕክቶች ከ24 ሰዓት በኋላ በራሳቸው ይጠፋሉ።",
  chatPlaceholder: (cityName) => `በ${cityName} የቀጥታ መረጃ ያጋሩ...`,
  sendMessage: "ላክ",
  sending: "በመላክ ላይ...",
  noChatMessages: "በዚህ ከተማ ገና መልዕክት የለም። የመጀመሪያውን ይጻፉ።",
  signInToChat: "በከተማ ውይይት ለመሳተፍ በ@username ይግቡ።",
  refresh: "አድስ",
  mapUnavailableTitle: "ካርታው አልተጫነም — የዝርዝር ሁኔታ ንቁ ነው",
  mapUnavailableBody: "መስመሮችን መፈለግ፣ ቦታዎችን ማረጋገጥ እና አዲስ ቦታ ማስቀመጥ ይችላሉ።",
  errLoadPins: "የመሳፈሪያ ቦታዎችን መጫን አልተቻለም።",
  errReactFailed: "ምላሹን ማስቀመጥ አልተቻለም።",
  errFollowFailed: "መከተልን ማዘመን አልተቻለም።",
  errMarkRead: "ማሳወቂያዎችን ማዘመን አልተቻለም።",
  errSpotExpired: "ይህ ቦታ ጊዜው አልፎበት ወይም ተሰርዞ ሊሆን ይችላል።",
  centeredGps: "በGPS ቦታዎ ላይ ተስተካክሏል",
  spotPublished: "የመሳፈሪያ ቦታው ታትሟል",
  alertPublished: "ቀጥታ ማስጠንቀቂያው ታትሟል",
  confirmedActive: "ቦታው ንቁ መሆኑ ተረጋግጧል",
  signInToConfirm: "ለማረጋገጥ @username ይምረጡ።",
  signInToPin: "ቦታ ለማስቀመጥ @username ይምረጡ።",
  queueLabel: "ሰልፍ",
  updateQueueLabel: "የሰልፍ ሁኔታ አዘምን",
  queueStatuses: {
    no_line: "ሰልፍ የለም",
    moving: "እየሄደ ነው",
    long_queue: "ረጅም ሰልፍ",
    no_taxis: "ታክሲ የለም",
  },
  fareCheckLabel: "የታሪፍ ግምገማ",
  fairLabel: "ተመጣጣኝ",
  overpricedLabel: "ውድ ነው",
  communityMedianLabel: "የማህበረሰብ አማካይ",
  weatherLabel: "ሁኔታ",
  weatherTags: {
    normal: "መደበኛ",
    night: "ሌሊት",
    rain: "ዝናብ",
  },
  photoLabel: "የመሳፈሪያ ቦታ ፎቶ (አማራጭ)",
  addPhotoLabel: "ፎቶ አክል",
  removePhotoLabel: "አስወግድ",
  photoCompressing: "በማስተካከል ላይ...",
  landmarkTagsLabel: "የምልክት መለያዎች (እስከ 4)",
  customTagPlaceholder: "ሌላ መለያ...",
  addTagLabel: "አክል",
  presetLandmarkTags: [
    "ከድልድይ ስር",
    "ሰማያዊ ኪዮስክ",
    "ነዳጅ ማደያ",
    "አደባባይ",
  ],
  savedCommutesLabel: "የተቀመጡ ጉዞዎች",
  saveCommuteLabel: "መስመር አስቀምጥ",
  commuteLabelPlaceholder: "ስም (ለምሳሌ ቤት)",
  homeLabel: "ቤት",
  workLabel: "ስራ",
  recentPostsLabel: "የልጥፍ ታሪክ",
  noRecentPosts: "እስካሁን የተለጠፈ ቦታ የለም።",
  commuterProfile: "የተጓዥ መገለጫ",
  preferencesSubtitle: "ምርጫዎችዎን ያስተካክሉ",
  applicationTitle: "መተግበሪያ",
  applicationSubtitle: "የመተግበሪያ ቅንብር",
  darkThemeLabel: "ጨለማ ገጽታ",
  doneLabel: "ተጠናቋል",
  downloadApkBtn: "APK አውርድ",
  pinsStat: "ቦታዎች",
  likesStat: "መውደዶች",
};

export function getStrings(lang: AppLang): UiStrings {
  return lang === "am" ? AM_STRINGS : EN_STRINGS;
}

export function formatPinTimestamp(
  isoDate: string | undefined | null,
  lang: AppLang,
  useEthCalendar: boolean
): string {
  if (!isoDate) return lang === "am" ? "አሁን" : "Just now";
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return lang === "am" ? "አሁን" : "Just now";

  if (useEthCalendar) {
    try {
      const eth = toEthiopianDateTime(isoDate);
      return lang === "am"
        ? `${eth.monthNameAm} ${eth.day}፣ ${eth.timeAm}`
        : `${eth.monthNameEn} ${eth.day}, ${eth.timeEn}`;
    } catch {
      // Fallback to relative
    }
  }

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === "am" ? `${diffSec}ሰ በፊት` : `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === "am" ? `${diffMin}ደ በፊት` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === "am" ? `${diffHr}ሰዓ በፊት` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return lang === "am" ? `${diffDays}ቀ በፊት` : `${diffDays}d ago`;
}
