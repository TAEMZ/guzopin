import '../models/guzopin_models.dart';

enum AppLang {
  en('en', 'EN'),
  am('am', 'አማ');

  const AppLang(this.code, this.shortLabel);
  final String code;
  final String shortLabel;

  static AppLang fromCode(String? code) {
    if (code == 'am') return AppLang.am;
    return AppLang.en;
  }
}

class AppStrings {
  final AppLang lang;

  const AppStrings(this.lang);

  static AppStrings of(AppLang lang) => AppStrings(lang);

  bool get isAm => lang == AppLang.am;

  String get appTitle => 'GuzoPin';
  String get claimUser => isAm ? '@ስም ይያዙ' : 'Claim @user';
  String get fromHint => isAm ? 'መነሻ (ለምሳሌ መገናኛ)' : 'From (e.g. Megenagna)';
  String get toHint => isAm ? 'መድረሻ (ለምሳሌ ቦሌ)' : 'Where to? (e.g. Bole)';
  String get whereToPill => isAm ? 'ወዴት መሄድ ይፈልጋሉ?' : 'Where to?';
  String get gebetaLayer => isAm ? 'ገበታ' : 'Gebeta';
  String get streetLayer => isAm ? 'ካርታ' : 'Street';
  String get fromLabel => isAm ? 'መነሻ' : 'From';
  String get toLabel => isAm ? 'መድረሻ' : 'To';
  String get allFilter => isAm ? 'ሁሉም' : 'All';
  String get pinSpot => isAm ? 'ቦታ አስቀምጥ' : 'Pin Spot';
  String get nearbySpots => isAm ? 'በአቅራቢያ ያሉ ቦታዎች' : 'Nearby Spots';
  String get clearRoute => isAm ? 'መንገድ አጽዳ' : 'Clear route';
  String get syncAction => isAm ? 'አስምር' : 'Sync';
  String get offlineCache => isAm ? 'ከመስመር ውጭ መሸጎጫ' : 'Offline cache';
  String get noSpotsFound => isAm
      ? 'እዚህ ገና ምንም ቦታ አልተገኘም። ለተጓዦች ለመርዳት ቦታ ያስቀምጡ።'
      : 'No spots found here yet. Tap Pin Spot to help fellow commuters.';
  String get pinHereQuestion => isAm
      ? 'እዚህ ጋር የታክሲ መጠበቂያ ቦታ ማስቀመጥ ይፈልጋሉ?'
      : 'Want to pin a taxi spot right here?';
  String get yesPinHere => isAm ? 'አዎ፣ አስቀምጥ' : 'Yes, Pin';
  String get selectCity => isAm ? 'ከተማ ይምረጡ' : 'Select City';
  String get searchCityHint => isAm ? 'ከተማ ይፈልጉ...' : 'Search city...';
  String get packAndGo => isAm ? 'ለከተማው ከመስመር ውጭ አስቀምጥ' : 'Pack & Go Offline';
  String get packSaved => isAm ? 'የከተማው መረጃ ከመስመር ውጭ ተቀምጧል' : 'City offline pack saved';
  String get communityChat => isAm ? 'የከተማ ውይይት' : 'City Chat';
  String get notificationsTitle => isAm ? 'ማሳወቂያዎች' : 'Notifications';
  String get markAllRead => isAm ? 'ሁሉንም እንደተነበበ ምልክት አድርግ' : 'Mark all read';
  String get settingsTitle => isAm ? 'ቅንብሮች' : 'Settings';
  String get ethiopianCalendarLabel => isAm ? 'የኢትዮጵያ ቀን አቆጣጠር' : 'Ethiopian Calendar';
  String get darkThemeLabel => isAm ? 'ጨለማ ገጽታ' : 'Dark Theme';
  String get languageLabel => isAm ? 'ቋንቋ' : 'Language';
  String get shareSpot => isAm ? 'አጋራ' : 'Share';
  String get copiedShareCard => isAm ? 'የማጋሪያ መልእክት ተቀድቷል' : 'Share card copied to clipboard';
  String get estimatedFare => isAm ? 'የሚገመት ታሪፍ' : 'Estimated Fare';
  String get fareSurgeDetected => isAm ? 'የታሪፍ ጭማሪ ተስተውሏል' : 'Fare surge detected';
  String get checkCorridorFare => isAm ? 'የመንገድ ታሪፍ ይመልከቱ' : 'Check corridor fare';
  String get wellLitAtNight => isAm ? 'ማታ ብርሃን አለው' : 'Well-lit at night';
  String get followUser => isAm ? 'ተጠቃሚን ተከተል' : 'Follow User';
  String get followingUser => isAm ? 'ተከትለዋል' : 'Following User';
  String get followRoute => isAm ? 'መንገዱን ተከተል' : 'Follow Route';
  String get followingRoute => isAm ? 'መንገዱን ተከትለዋል' : 'Following Route';
  String get writeMessageHint => isAm ? 'ለከተማው ተጓዦች መልእክት ይጻፉ...' : 'Message commuters in this city...';
  String get send => isAm ? 'ላክ' : 'Send';
  String get emptyChat => isAm
      ? 'ገና መልእክት የለም። የመጀመሪያውን የትራንስፖርት መረጃ ያጋሩ!'
      : 'No messages yet. Share the first transit update!';
  String get claimUsernameFirst => isAm
      ? 'መጀመሪያ @username ይያዙ።'
      : 'Claim a @username first.';
  String get pinTransportSpot => isAm ? 'የትራንስፖርት ቦታ አስቀምጥ' : 'Pin Transport Spot';
  String get standingSpot => isAm ? 'ቋሚ ቦታ' : 'Standing Spot';
  String get liveAlert90m => isAm ? 'የ90 ደቂቃ ማንቂያ' : '90m Live Alert';
  String get landmarkHint => isAm ? 'የመለያ ምልክት' : 'Landmark hint';
  String get minFareEtb => isAm ? 'ዝቅተኛ ታሪፍ (ብር)' : 'Min Fare (ETB)';
  String get maxFareEtb => isAm ? 'ከፍተኛ ታሪፍ (ብር)' : 'Max Fare (ETB)';
  String get publishStandingSpot => isAm ? 'ቋሚ ቦታ አትም' : 'Publish Standing Spot';
  String get postLiveAlert => isAm ? 'የ90 ደቂቃ ማንቂያ ላክ' : 'Post 90m Live Alert';
  String get enterFromAndToError => isAm
      ? 'እባክዎ መነሻ እና መድረሻ ቦታዎችን ያስገቡ።'
      : 'Enter both From and To places.';
  String get offlineError => isAm
      ? 'ከመስመር ውጭ ነዎት — መረጃው በአካባቢ መሸጎጫ ላይ ነው።'
      : 'Offline — showing cached data.';
  String get checkUpdate => isAm ? 'አዲስ ስሪት ይፈትሹ' : 'Check APK update';
  String get passphraseLabel =>
      isAm ? 'የይለፍ ሐረግ (አማራጭ)' : 'Passphrase (optional)';
  String get passphraseHint => isAm
      ? 'ቢያንስ 4 ቁምፊዎች (ለመግባት/መመዝገብ)'
      : '4+ chars to register or log back in';
  String get passphraseTooShort => isAm
      ? 'የይለፍ ሐረግ ቢያንስ 4 ቁምፊዎች መሆን አለበት።'
      : 'Passphrase must be at least 4 characters.';

  // Phase 3 strings
  String get splashTagline => isAm
      ? 'የኢትዮጵያ የትራንስፖርት መረጃ'
      : 'Crowdsourced Transit, Live';
  String get queueMeterTitle => isAm ? 'የሰልፍ ሁኔታ' : 'Queue Status';
  String get updateQueueLabel => isAm ? 'የሰልፍ ሁኔታ አዘምን' : 'Update Queue';
  String get realFareCheck => isAm ? 'የታሪፍ ትክክለኛነት' : 'Real Fare Check';
  String get medianFareLabel => isAm ? 'የማህበረሰብ መካከለኛ' : 'Community median';
  String get transferRoutesTitle => isAm ? 'ባለ 2-ደረጃ መንገዶች' : '2-Leg Transfer Routes';
  String get leg1Label => isAm ? 'መጀመሪያ' : 'Leg 1';
  String get leg2Label => isAm ? 'ሁለተኛ' : 'Leg 2';
  String get viaHub => isAm ? 'በ' : 'via';
  String get savedCommutesTitle => isAm ? 'የተቀመጡ ጉዞዎች' : 'Saved Commutes';
  String get saveCommuteAction => isAm ? 'ጉዞ አስቀምጥ' : 'Save Route';
  String get commuteLabelHint => isAm ? 'ስም (ለምሳሌ ቤት → ሥራ)' : 'Label (e.g. Home ↔ Work)';
  String get recentPostsTitle => isAm ? 'የቅርብ ጊዜ ልጥፎች' : 'Post History';
  String get noRecentPosts => isAm ? 'ገና ምንም ልጥፍ የለም' : 'No posts yet';
  String get landmarkTagsLabel => isAm ? 'የመለያ ምልክቶች' : 'Landmark Tags';
  String get landmarkTagHint => isAm ? 'ተጨማሪ መለያ ያክሉ...' : 'Add custom tag...';
  String get weatherConditionLabel => isAm ? 'የአየር/ጊዜ ሁኔታ' : 'Condition';

  String queueStatusLabel(QueueStatus status) {
    if (!isAm) return status.label;
    switch (status) {
      case QueueStatus.noLine:
        return 'ሰልፍ የለም';
      case QueueStatus.moving:
        return 'እየተንቀሳቀሰ ነው';
      case QueueStatus.longQueue:
        return 'ረጅም ሰልፍ';
      case QueueStatus.noTaxis:
        return 'ታክሲ የለም';
    }
  }

  String fareVerdictLabel(FareVerdict verdict) {
    if (!isAm) return verdict.label;
    switch (verdict) {
      case FareVerdict.fair:
        return 'ተመጣጣኝ';
      case FareVerdict.overpriced:
        return 'ውድ ነው';
    }
  }

  String weatherTagLabel(WeatherTag tag) {
    if (!isAm) return tag.label;
    switch (tag) {
      case WeatherTag.normal:
        return 'መደበኛ';
      case WeatherTag.night:
        return 'ማታ';
      case WeatherTag.rain:
        return 'ዝናብ';
    }
  }

  String transportLabel(TransportType type) {
    if (!isAm) return type.label;
    switch (type) {
      case TransportType.minibus:
        return 'ሚኒባስ';
      case TransportType.anbessaBus:
        return 'አንበሳ ባስ';
      case TransportType.shegerBus:
        return 'ሸገር ባስ';
      case TransportType.bajaj:
        return 'ባጃጅ';
      case TransportType.lada:
        return 'ላዳ';
      case TransportType.lightRail:
        return 'ቀላል ባቡር';
      case TransportType.rideSpot:
        return 'ራይድ መጠበቂያ';
      case TransportType.intercityBus:
        return 'የክልል አውቶቡስ';
      case TransportType.ride:
        return 'ራይድ';
      case TransportType.feres:
        return 'ፈረስ';
      case TransportType.yango:
        return 'ያንጎ';
    }
  }

  String alertLabel(LiveAlertType alert) {
    if (!isAm) return alert.label;
    switch (alert) {
      case LiveAlertType.longQueue:
        return 'ረጅም ሰልፍ';
      case LiveAlertType.noTaxis:
        return 'ታክሲ የለም';
      case LiveAlertType.fastMoving:
        return 'በፍጥነት እየሄደ ነው';
      case LiveAlertType.roadblockDetour:
        return 'መንገድ ተዘግቷል';
      case LiveAlertType.fareSurge:
        return 'የታሪፍ ጭማሪ';
    }
  }

  String reactionLabel(ReactionType reaction) {
    if (!isAm) return reaction.label;
    switch (reaction) {
      case ReactionType.like:
        return 'አመሰግናለሁ';
      case ReactionType.dislike:
        return 'አሮጌ ነው';
      case ReactionType.stillHere:
        return 'አሁንም አለ';
    }
  }

  String timeWindowLabel(TimeWindow window) {
    if (!isAm) return window.label;
    switch (window) {
      case TimeWindow.morning:
        return 'ጠዋት';
      case TimeWindow.daytime:
        return 'ቀን';
      case TimeWindow.evening:
        return 'ማታ';
      case TimeWindow.lateNight:
        return 'ሌሊት';
    }
  }

  // Phase 4 strings
  String get onboardingSkip => isAm ? 'ዝለል' : 'Skip';
  String get onboardingNext => isAm ? 'ቀጥል' : 'Next';
  String get onboardingGetStarted => isAm ? 'ጀምር' : 'Get Started';
  String get trialEndedTitle => isAm ? 'የ14 ቀን ነጻ ሙከራ አልቋል' : '14-Day Trial Ended';
  String get upgradeProChapa =>
      isAm ? 'ወደ 1-ዓመት Pro አሻሽል (Chapa 199 ብር)' : 'Upgrade to 1-Year Pro (199 ETB)';
  String get replyAction => isAm ? 'መልስ' : 'Reply';
  String get replyingTo => isAm ? 'ለዚህ መልስ' : 'Replying to';
  String get shareLocation => isAm ? 'ቦታ አጋራ' : 'Share Location';
  String get sharePin => isAm ? 'ቦታ ምረጥ' : 'Share Pin';
  String get shareInChat => isAm ? 'በውይይት አጋራ' : 'Share in Chat';
  String get copyLink => isAm ? 'ሊንክ ቅዳ' : 'Copy Link';
  String get linkCopied => isAm ? 'ሊንክ ተቀድቷል' : 'Pin link copied';
  String get followedMentionsOnly =>
      isAm ? 'የሚከተሏቸውን ተጠቃሚዎች ይጥቀሱ' : 'Mention followed commuters';

  String ethiopianMonth(int month) {
    const enMonths = [
      'Meskerem',
      'Tikimt',
      'Hidar',
      'Tahsas',
      'Tir',
      'Yekatit',
      'Megabit',
      'Miazia',
      'Ginbot',
      'Sene',
      'Hamle',
      'Nehase',
      'Pagumen',
    ];
    const amMonths = [
      'መስከረም',
      'ጥቅምት',
      'ኅዳር',
      'ታኅሣሥ',
      'ጥር',
      'የካቲት',
      'መጋቢት',
      'ሚያዝያ',
      'ግንቦት',
      'ሰኔ',
      'ሐምሌ',
      'ነሐሴ',
      'ጳጉሜን',
    ];
    final idx = (month - 1).clamp(0, 12);
    return isAm ? amMonths[idx] : enMonths[idx];
  }
}
