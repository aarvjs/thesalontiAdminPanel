// test-production-update.cjs
// Automated verification suite for The Salon Times production update:
// 1. Gender toggle removal & automatic profile gender sync
// 2. Partner dashboard navigation hierarchy simplification
// 3. Super Admin featured services integration with Partner salon creation & Customer salon discovery

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

const rootDir = path.resolve(__dirname, '..', '..');
const theSalonDir = path.join(rootDir, 'thesalon');

console.log('--- STARTING PRODUCTION UPDATE TEST SUITE ---\n');

// --------------------------------------------------------------------------
// TEST 1: Manual Gender Toggle Removal
// --------------------------------------------------------------------------
runTest('1.1 Customer Drawer has manual gender switch removed', () => {
  const filePath = path.join(theSalonDir, 'lib/features/customer/home/widgets/customer_drawer.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(!content.includes('_handleGenderSwitch'), 'customer_drawer.dart should not contain _handleGenderSwitch');
  assert(!content.includes('STYLE EXPERIENCE'), 'customer_drawer.dart should not contain STYLE EXPERIENCE container');
  assert(!content.includes('_isSwitchingGender'), 'customer_drawer.dart should not contain _isSwitchingGender');
});

runTest('1.2 Customer Profile Screen has manual gender switch card removed', () => {
  const filePath = path.join(theSalonDir, 'lib/features/customer/profile/screens/profile_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(!content.includes('_buildGenderSwitchCard'), 'profile_screen.dart should not contain _buildGenderSwitchCard');
  assert(!content.includes('_isUpdatingGender'), 'profile_screen.dart should not contain _isUpdatingGender');
});

runTest('1.3 Customer Home Screen automatically syncs theme from profile gender', () => {
  const filePath = path.join(theSalonDir, 'lib/features/customer/home/screens/customer_home_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('CustomerProfileService.instance.currentProfile'), 'customer_home_screen.dart should read gender from CustomerProfileService');
  assert(content.includes('customerMale'), 'customer_home_screen.dart should set customerMale');
  assert(content.includes('customerFemale'), 'customer_home_screen.dart should set customerFemale');
});

// --------------------------------------------------------------------------
// TEST 2: Partner Dashboard Navigation Hierarchy Simplification
// --------------------------------------------------------------------------
runTest('2.1 Partner Bottom Navigation has 5 clean tabs', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/navigation/partner_bottom_navigation.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes("'Dashboard'"), 'Should contain Dashboard tab');
  assert(content.includes("'My Salons'"), 'Should contain My Salons tab');
  assert(content.includes("'Bookings'"), 'Should contain Bookings tab');
  assert(content.includes("'Earnings'"), 'Should contain Earnings tab');
  assert(content.includes("'Profile'"), 'Should contain Profile tab');
});

runTest('2.2 Partner Navigation Shell maps the 5 main tabs', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/navigation/partner_navigation_shell.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('PartnerDashboardScreen'), 'Shell must contain PartnerDashboardScreen');
  assert(content.includes('BranchesScreen'), 'Shell must contain BranchesScreen under My Salons');
  assert(content.includes('PartnerBookingsScreen'), 'Shell must contain PartnerBookingsScreen');
  assert(content.includes('EarningsScreen'), 'Shell must contain EarningsScreen');
  assert(content.includes('PartnerProfileScreen'), 'Shell must contain PartnerProfileScreen');
});

runTest('2.3 Partner Drawer is simplified to 6 core menu options', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/navigation/partner_drawer.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes("'Dashboard'"), 'Drawer must contain Dashboard');
  assert(content.includes("'My Salons'"), 'Drawer must contain My Salons');
  assert(content.includes("'Bookings'"), 'Drawer must contain Bookings');
  assert(content.includes("'Earnings'"), 'Drawer must contain Earnings');
  assert(content.includes("'Profile'"), 'Drawer must contain Profile');
  assert(content.includes("'Settings & Verification'"), 'Drawer must contain Settings & Verification');
  // Should NOT contain standalone individual branches/home service as top level menu items
  assert(!content.includes("'Salon Branches'"), 'Drawer should not have separate Salon Branches option');
  assert(!content.includes("'Salon Services'"), 'Drawer should not have separate Salon Services option');
});

runTest('2.4 Salon Details Screen has comprehensive 5-tab management scoped to salon', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/salon/screens/salon_details_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('Overview'), 'SalonDetailsScreen must have Overview tab');
  assert(content.includes('Services'), 'SalonDetailsScreen must have Services tab');
  assert(content.includes('Staff & Manager'), 'SalonDetailsScreen must have Staff & Manager tab');
  assert(content.includes('Hours & Location'), 'SalonDetailsScreen must have Hours & Location tab');
  assert(content.includes('Home Service'), 'SalonDetailsScreen must have Home Service tab');
  assert(content.includes('offeredFeaturedServiceIds'), 'SalonDetailsScreen must display mapped offeredFeaturedServiceIds');
});

// --------------------------------------------------------------------------
// TEST 3: Super Admin Featured Services Connected with Partner & Customer
// --------------------------------------------------------------------------
runTest('3.1 Partner models support offeredFeaturedServiceIds', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/models/partner_models.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('final List<String> offeredFeaturedServiceIds;'), 'Partner models must declare offeredFeaturedServiceIds');
  assert(content.includes("'offeredFeaturedServiceIds': offeredFeaturedServiceIds"), 'toMap must include offeredFeaturedServiceIds');
  assert(content.includes("map['offeredFeaturedServiceIds']"), 'fromMap must deserialize offeredFeaturedServiceIds');
});

runTest('3.2 Customer SalonModel supports offeredFeaturedServiceIds', () => {
  const filePath = path.join(theSalonDir, 'lib/features/customer/home/models/salon_model.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('final List<String> offeredFeaturedServiceIds;'), 'Customer SalonModel must declare offeredFeaturedServiceIds');
  assert(content.includes("data['offeredFeaturedServiceIds']"), 'Customer fromFirestore must deserialize offeredFeaturedServiceIds');
});

runTest('3.3 CreateSalonScreen streams featured services, provides "Select Salon Services" and "+ Add Custom"', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/onboarding/screens/create_salon_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('Select Salon Services'), 'CreateSalonScreen must have "Select Salon Services" header');
  assert(content.includes('streamActiveFeaturedServices'), 'CreateSalonScreen must stream active featured services from Firebase');
  assert(content.includes('_selectedFeaturedServiceIds'), 'CreateSalonScreen must maintain _selectedFeaturedServiceIds');
  assert(content.includes('Custom Salon Services'), 'CreateSalonScreen must have "Custom Salon Services" header');
  assert(content.includes('_showAddCustomServiceBottomSheet'), 'CreateSalonScreen must provide bottom sheet to add custom services');
  assert(content.includes('offeredFeaturedServiceIds: allOfferedIds.toList()'), 'CreateSalonScreen must save offeredFeaturedServiceIds on new SalonModel');
});

runTest('3.4 FeaturedServiceService.doesSalonOfferService strict filtering logic test', () => {
  // Simulate the discovery filtering algorithm directly:
  function simulateDoesSalonOfferService(salon, featuredService) {
    const fsIdLower = featuredService.id.trim().toLowerCase();
    const fsNameLower = featuredService.name.trim().toLowerCase();
    const fsSlug = fsNameLower.replace(/\s+/g, '_');

    if (salon.offeredFeaturedServiceIds && salon.offeredFeaturedServiceIds.length > 0) {
      for (const off of salon.offeredFeaturedServiceIds) {
        const offLower = off.trim().toLowerCase();
        const offSlug = offLower.replace('fs_', '').replace(/\s+/g, '_');
        if (offLower === fsIdLower || offLower === fsNameLower || offSlug === fsSlug || offSlug === fsNameLower) {
          return true;
        }
      }
    }
    const searchTerms = [fsNameLower, featuredService.category.trim().toLowerCase()];
    if (salon.services && Array.isArray(salon.services)) {
      for (const s of salon.services) {
        const sName = (s.name || '').trim().toLowerCase();
        const sCat = (s.category || '').trim().toLowerCase();
        for (const term of searchTerms) {
          if (sName === term || (term.length > 3 && sName.includes(term))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  const haircutService = { id: 'fs_haircut', name: 'Haircut', category: 'Haircut' };
  const facialService = { id: 'fs_facial', name: 'Facial', category: 'Facial' };
  const hairColourService = { id: 'fs_hair_colour', name: 'Hair Colour', category: 'Hair Colour' };

  // Salon A selected Haircut and Hair Styling
  const salonA = {
    id: 'salon_a',
    name: 'Salon A (Hair Specialists)',
    category: 'Unisex Salon',
    offeredFeaturedServiceIds: ['fs_haircut', 'haircut'],
    services: [{ id: 'srv_1', name: 'Precision Haircut' }],
  };

  // Salon B selected Hair Colour and Facial
  const salonB = {
    id: 'salon_b',
    name: 'Salon B (Skin & Colour Studio)',
    category: 'Unisex Salon',
    offeredFeaturedServiceIds: ['fs_hair_colour', 'fs_facial'],
    services: [{ id: 'srv_2', name: 'Hydra Facial' }],
  };

  // Scenario 1: Customer clicks "Haircut"
  const haircutSalons = [salonA, salonB].filter(salon => simulateDoesSalonOfferService(salon, haircutService));
  assert(haircutSalons.some(s => s.id === 'salon_a'), 'Salon A MUST be returned for Haircut');
  assert(!haircutSalons.some(s => s.id === 'salon_b'), 'Salon B MUST NOT be returned for Haircut');

  // Scenario 2: Customer clicks "Facial"
  const facialSalons = [salonA, salonB].filter(salon => simulateDoesSalonOfferService(salon, facialService));
  assert(!facialSalons.some(s => s.id === 'salon_a'), 'Salon A MUST NOT be returned for Facial');
  assert(facialSalons.some(s => s.id === 'salon_b'), 'Salon B MUST be returned for Facial');

  // Scenario 3: Customer clicks "Hair Colour"
  const colourSalons = [salonA, salonB].filter(salon => simulateDoesSalonOfferService(salon, hairColourService));
  assert(!colourSalons.some(s => s.id === 'salon_a'), 'Salon A MUST NOT be returned for Hair Colour');
  assert(colourSalons.some(s => s.id === 'salon_b'), 'Salon B MUST be returned for Hair Colour');
});

// --------------------------------------------------------------------------
// TEST 4: UI Overflow Checks (No 52px, 90px, 125px overflow banners)
// --------------------------------------------------------------------------
runTest('4.1 Partner Bottom Navigation items are wrapped in Expanded to prevent 52px overflow', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/navigation/partner_bottom_navigation.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('Expanded('), 'Bottom nav items must be wrapped in Expanded');
  assert(content.includes('FittedBox('), 'Bottom nav labels must use FittedBox');
});

runTest('4.2 Create Salon Screen headers are wrapped in Expanded to prevent 90px & 125px overflow', () => {
  const filePath = path.join(theSalonDir, 'lib/features/partner/onboarding/screens/create_salon_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('Select Salon Services'), 'Must include Select Salon Services');
  assert(content.includes('Custom Salon Services'), 'Must include Custom Salon Services');
  // Check that header columns are inside Expanded
  assert(content.includes('Expanded(\n              child: Column(\n                crossAxisAlignment: CrossAxisAlignment.start,\n                children: [\n                  const Text(\n                    \'Select Salon Services\''), 'Select Salon Services column must be in Expanded');
});

runTest('4.3 Service Discovery Screen dynamically syncs fresh Firestore salons', () => {
  const filePath = path.join(theSalonDir, 'lib/features/customer/explore/screens/service_discovery_screen.dart');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(content.includes('fetchNearbySalonsFromFirestore'), 'ServiceDiscoveryScreen must call fetchNearbySalonsFromFirestore');
  assert(content.includes('PartnerState.instance.salons'), 'ServiceDiscoveryScreen must merge PartnerState salons');
});

// --------------------------------------------------------------------------
// TEST 5: Partner Feature Permissions, Real-Time Suspension & Real Audit Logs
// --------------------------------------------------------------------------
const theAdminDir = path.join(rootDir, 'theadmin');

runTest('5.1 AdminContext uses 100% live Firestore streams with zero static INITIAL_* data', () => {
  const filePath = path.join(theAdminDir, 'context/AdminContext.js');
  const content = fs.readFileSync(filePath, 'utf8');
  assert(!content.includes('INITIAL_SALONS'), 'AdminContext must not use static INITIAL_SALONS');
  assert(!content.includes('INITIAL_BRANCHES'), 'AdminContext must not use static INITIAL_BRANCHES');
  assert(!content.includes('INITIAL_BOOKINGS'), 'AdminContext must not use static INITIAL_BOOKINGS');
  assert(!content.includes('INITIAL_SERVICES'), 'AdminContext must not use static INITIAL_SERVICES');
  assert(!content.includes('INITIAL_CUSTOMERS'), 'AdminContext must not use static INITIAL_CUSTOMERS');
  assert(!content.includes('INITIAL_LOGS'), 'AdminContext must not use static INITIAL_LOGS');
  assert(content.includes('collection(db, "activity_logs")'), 'AdminContext must stream/write real activity_logs');
  assert(content.includes('normalizeEnabledFeatures'), 'AdminContext must normalize all 10 feature module flags');
});

runTest('5.2 Admin feature module keys match Flutter PartnerFeatureKeys 1:1', () => {
  const adminConst = fs.readFileSync(path.join(theAdminDir, 'lib/constants.js'), 'utf8');
  const flutterModels = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/models/partner_models.dart'), 'utf8');
  const keys = [
    'salonProfile',
    'branchManagement',
    'serviceManagement',
    'staffManagement',
    'appointmentManagement',
    'bookingManagement',
    'homeService',
    'offersDiscounts',
    'earningsReports',
    'customerReviews',
  ];
  for (const key of keys) {
    assert(adminConst.includes(`key: "${key}"`), `constants.js must include ${key}`);
    assert(flutterModels.includes(`'${key}'`), `partner_models.dart must include ${key}`);
  }
});

runTest('5.3 Admin suspendPartner & reactivatePartner sync partner & salon suspension in Firestore', () => {
  const contextContent = fs.readFileSync(path.join(theAdminDir, 'context/AdminContext.js'), 'utf8');
  const partnersPage = fs.readFileSync(path.join(theAdminDir, 'app/admin/partners/page.js'), 'utf8');
  assert(contextContent.includes('accountStatus: "Suspended"'), 'suspendPartner must set accountStatus: Suspended');
  assert(contextContent.includes('suspensionReason: cleanReason'), 'suspendPartner must store suspensionReason');
  assert(contextContent.includes('syncPartnerSuspensionToSalons'), 'suspendPartner must sync suspension to salons');
  assert(partnersPage.includes('!isSuspended ?'), 'Partners table must show Suspend button for non-suspended partners');
});

runTest('5.4 Flutter PartnerState streams partners/{uid} real-time & enforces suspension immediately', () => {
  const partnerState = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/data/partner_state.dart'), 'utf8');
  const navShell = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/navigation/partner_navigation_shell.dart'), 'utf8');
  const guards = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/widgets/partner_access_guards.dart'), 'utf8');
  const custLoc = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/services/customer_location_state.dart'), 'utf8');

  assert(partnerState.includes('watchPartnerProfile'), 'PartnerState must subscribe to real-time watchPartnerProfile');
  assert(navShell.includes('partner.isSuspended') && navShell.includes('PartnerSuspendedView'), 'PartnerNavigationShell must immediately lock when suspended');
  assert(guards.includes('PartnerFeatureDisabledView'), 'Guards must include PartnerFeatureDisabledView');
  assert(custLoc.includes("data['isPartnerSuspended'] == true"), 'CustomerLocationState must hide suspended partner salons');
});

runTest('5.5 All major Partner screens enforce Admin feature permissions via guards', () => {
  const checks = [
    ['lib/features/partner/dashboard/screens/partner_dashboard_screen.dart', 'canOfferHomeService'],
    ['lib/features/partner/salon/screens/branches_screen.dart', 'canManageBranches'],
    ['lib/features/partner/salon/screens/salon_details_screen.dart', 'canManageServices'],
    ['lib/features/partner/salon/screens/edit_salon_screen.dart', 'PartnerFeatureKeys.salonProfile'],
    ['lib/features/partner/services/screens/services_screen.dart', 'canManageServices'],
    ['lib/features/partner/services/screens/add_service_screen.dart', 'canUseOffersDiscounts'],
    ['lib/features/partner/staff/screens/staff_screen.dart', 'canManageStaff'],
    ['lib/features/partner/onboarding/screens/create_branch_manager_screen.dart', 'PartnerFeatureKeys.staffManagement'],
    ['lib/features/partner/home_service/screens/home_service_settings_screen.dart', 'PartnerFeatureKeys.homeService'],
    ['lib/features/partner/earnings/screens/earnings_screen.dart', 'canViewEarnings'],
    ['lib/features/partner/bookings/screens/partner_bookings_screen.dart', 'canManageBookings'],
    ['lib/features/partner/bookings/screens/booking_details_screen.dart', 'canManageAppointments'],
    ['lib/features/partner/profile/screens/partner_profile_screen.dart', 'canViewCustomerReviews'],
  ];
  for (const [rel, token] of checks) {
    const content = fs.readFileSync(path.join(theSalonDir, rel), 'utf8');
    assert(content.includes(token), `${rel} must check ${token}`);
  }
});

runTest('5.6 Firestore rules cover activity_logs, platform_settings & super admin partner moderation', () => {
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert(rules.includes('match /activity_logs/{logId}'), 'firestore.rules must configure activity_logs');
  assert(rules.includes('allow update, delete: if false;'), 'activity_logs must be append-only');
  assert(rules.includes('match /system/platform_settings'), 'firestore.rules must configure platform_settings');
});

// --------------------------------------------------------------------------
// TEST 6: Franchise Salons Grid, Ratings, Delete Account, Blogs, Forgot Password & Banner Promotion
// --------------------------------------------------------------------------
runTest('6.1 Customer home shows Franchise Salons 2-column vertical grid (6 items + View All)', () => {
  const home = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/screens/customer_home_screen.dart'), 'utf8');
  const section = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/widgets/salon_section.dart'), 'utf8');
  const card = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/widgets/salon_card.dart'), 'utf8');
  const allSalons = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/screens/all_salons_screen.dart'), 'utf8');
  assert(home.includes('Franchise Salons'), 'customer_home_screen must use Franchise Salons title');
  assert(home.includes('isVerticalGrid: true') && home.includes('maxGridItems: 6'), 'customer_home_screen must render vertical grid of 6 salons');
  assert(home.includes('AllSalonsScreen'), 'View All must navigate to AllSalonsScreen');
  assert(section.includes('crossAxisCount: 2'), 'SalonSection vertical grid must have 2 columns');
  assert(section.includes('View All Salons'), 'SalonSection must show View All button');
  assert(card.includes('isCompactGrid'), 'SalonCard must support compact grid mode');
  assert(allSalons.includes('crossAxisCount: 2'), 'AllSalonsScreen must render 2-column vertical grid');
});

runTest('6.2 Customer can rate & review salons via Firestore subcollection & live average update', () => {
  const revSvc = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/salon/services/salon_review_service.dart'), 'utf8');
  const details = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/salon/screens/customer_salon_details_screen.dart'), 'utf8');
  assert(revSvc.includes("collection('reviews')"), 'SalonReviewService must write to salon reviews subcollection');
  assert(revSvc.includes("'rating': avg") && revSvc.includes("'reviewCount': count"), 'SalonReviewService must recalculate rating & reviewCount');
  assert(details.includes('_showRateSalonDialog') && details.includes('streamSalonReviews'), 'CustomerSalonDetailsScreen must allow rating & display live reviews');
});

runTest('6.3 Customer & Partner Profiles support Delete Account & Rules permit owner delete', () => {
  const custProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/profile/screens/profile_screen.dart'), 'utf8');
  const partProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/profile/screens/partner_profile_screen.dart'), 'utf8');
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert(custProf.includes('_confirmDeleteAccount') && custProf.includes('user.delete()'), 'Customer Profile must implement Delete Account');
  assert(partProf.includes('_confirmDeletePartnerAccount') && partProf.includes('user.delete()'), 'Partner Profile must implement Delete Partner Account');
  assert(rules.includes('allow delete: if isOwner(uid) || isSuperAdmin();'), 'Customer firestore rules must allow owner deletion');
  assert(rules.includes('allow delete: if isOwner(partnerId) || isSuperAdmin();'), 'Partner firestore rules must allow owner deletion');
});

runTest('6.4 Admin Blogs CRUD + Customer & Partner Profile Blog Viewer', () => {
  const adminBlogs = fs.readFileSync(path.join(theAdminDir, 'app/admin/blogs/page.js'), 'utf8');
  const sidebar = fs.readFileSync(path.join(theAdminDir, 'components/layout/Sidebar.js'), 'utf8');
  const blogScreen = fs.readFileSync(path.join(theSalonDir, 'lib/features/blogs/screens/blogs_screen.dart'), 'utf8');
  const custProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/profile/screens/profile_screen.dart'), 'utf8');
  const partProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/profile/screens/partner_profile_screen.dart'), 'utf8');
  assert(adminBlogs.includes('doc(db, "blogs", blogId)'), 'Admin Blogs page must persist to Firestore blogs');
  assert(sidebar.includes('BookOpen'), 'Admin Sidebar must include Blogs icon');
  assert(blogScreen.includes('BlogsScreen') && blogScreen.includes('BlogDetailScreen'), 'Flutter app must have BlogsScreen & BlogDetailScreen');
  assert(custProf.includes('AppRoutes.customerBlogs'), 'Customer profile must link to blogs');
  assert(partProf.includes('AppRoutes.partnerBlogs'), 'Partner profile must link to blogs');
});

runTest('6.5 Partner & Manager Forgot Password flows use real Firebase Auth/OTP/Reset', () => {
  const partLogin = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/auth/screens/partner_login_screen.dart'), 'utf8');
  const mgrLogin = fs.readFileSync(path.join(theSalonDir, 'lib/features/branch_manager/auth/screens/manager_login_screen.dart'), 'utf8');
  const partProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/profile/screens/partner_profile_screen.dart'), 'utf8');
  assert(partLogin.includes('_showForgotPasswordModal') && partLogin.includes('verifyPhoneNumber') && partLogin.includes('sendPasswordResetEmail'), 'Partner login must offer OTP + Email password reset');
  assert(mgrLogin.includes('sendPasswordResetEmail'), 'Manager login must offer Firebase reset email');
  assert(partProf.includes('_showChangePasswordDialog') && partProf.includes('updatePassword'), 'Partner profile must allow password update');
});

runTest('6.6 Banner Promotion Request <-> Admin Accept/Upload/Reject <-> Realtime Messages & Valid Rules', () => {
  const partBanner = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/banner_promotion/screens/banner_promotion_screen.dart'), 'utf8');
  const adminBanner = fs.readFileSync(path.join(theAdminDir, 'app/admin/banner-requests/page.js'), 'utf8');
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
  assert(partBanner.includes("collection('banner_promotion_requests')"), 'Partner banner screen must submit/stream banner_promotion_requests');
  assert(adminBanner.includes('banner_promotion_requests') && adminBanner.includes('homeSliders'), 'Admin banner requests must manage requests and publish live homeSliders');
  assert(rules.includes('match /blogs/{blogId}') && rules.includes('match /banner_promotion_requests/{requestId}') && rules.includes('match /reviews/{reviewId}'), 'firestore.rules must cover blogs, banner_promotion_requests & reviews');
  assert(!storageRules.includes('firestore.get') && !storageRules.includes('firestore.exists'), 'storage.rules must NOT contain cross-service firestore calls');
});

// --------------------------------------------------------------------------
// TEST 7: Gender-Targeted Featured Services & Timed Partner ₹-Off Service Offers
// --------------------------------------------------------------------------
runTest('7.1 Admin Featured Services supports targetGender (unisex default, male, female)', () => {
  const fsPage = fs.readFileSync(path.join(theAdminDir, 'app/admin/featured-services/page.js'), 'utf8');
  assert(fsPage.includes('targetGender: "unisex"'), 'Featured services presets must default targetGender to unisex');
  assert(fsPage.includes('GENDER_OPTIONS') && fsPage.includes('setFormTargetGender'), 'Admin modal must allow selecting Unisex / Male / Female');
});

runTest('7.2 Flutter FeaturedServicesSection filters services by customer gender & matches unisex', () => {
  const fsModel = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/models/featured_service_model.dart'), 'utf8');
  const fsSection = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/home/widgets/featured_services_section.dart'), 'utf8');
  const createSalon = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/onboarding/screens/create_salon_screen.dart'), 'utf8');
  assert(fsModel.includes('matchesCustomerGender') && fsModel.includes("targetGender = 'unisex'"), 'FeaturedServiceModel must include unisex-default targetGender matching');
  assert(fsSection.includes('matchesCustomerGender(isMale: isMale)'), 'FeaturedServicesSection must filter services by customer gender');
  assert(createSalon.includes('fs.targetGenderLabel'), 'CreateSalonScreen must display gender target tags on featured services');
});

runTest('7.3 Partner Salon Services support timed ₹-off offers, removal & live Customer display', () => {
  const pModels = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/models/partner_models.dart'), 'utf8');
  const addSrv = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/services/screens/add_service_screen.dart'), 'utf8');
  const srvList = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/services/screens/services_screen.dart'), 'utf8');
  const pState = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/data/partner_state.dart'), 'utf8');
  const custDetails = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/salon/screens/customer_salon_details_screen.dart'), 'utf8');
  assert(pModels.includes('offerDiscountAmount') && pModels.includes('offerStartAt') && pModels.includes('offerEndAt') && pModels.includes('effectivePrice'), 'SalonServiceModel must model timed ₹-off offers');
  assert(addSrv.includes('_hasOfferEnabled') && addSrv.includes('Remove Offer from Service'), 'AddServiceScreen must configure and remove timed ₹-off offers');
  assert(srvList.includes('removeOfferFromService') && pState.includes('removeOfferFromService'), 'ServicesScreen & PartnerState must support 1-tap Remove Offer');
  assert(custDetails.includes('effectivePrice') && custDetails.includes('offerScheduleSummary'), 'CustomerSalonDetailsScreen must display active/upcoming ₹-off offers and apply effectivePrice');
});

// --------------------------------------------------------------------------
// TEST 8: Razorpay Payment Gateway, End-to-End Billing & Manager Service Creation
// --------------------------------------------------------------------------
runTest('8.1 Razorpay .env config exists without client secret & razorpay_flutter is integrated', () => {
  const envFile = fs.readFileSync(path.join(theSalonDir, '.env'), 'utf8');
  const envExample = fs.readFileSync(path.join(theSalonDir, '.env.example'), 'utf8');
  const pubspec = fs.readFileSync(path.join(theSalonDir, 'pubspec.yaml'), 'utf8');
  const mainDart = fs.readFileSync(path.join(theSalonDir, 'lib/main.dart'), 'utf8');
  const rzpSvc = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/payments/services/razorpay_payment_service.dart'), 'utf8');
  assert(envFile.includes('RAZORPAY_KEY_ID='), '.env must define RAZORPAY_KEY_ID');
  assert(!/^RAZORPAY_KEY_SECRET=/m.test(envFile), '.env must NOT ship an active RAZORPAY_KEY_SECRET in client app');
  assert(envExample.includes('RAZORPAY_KEY_ID='), '.env.example must document RAZORPAY_KEY_ID');
  assert(pubspec.includes('razorpay_flutter:') && pubspec.includes('flutter_dotenv:'), 'pubspec.yaml must declare razorpay_flutter and flutter_dotenv');
  assert(mainDart.includes("dotenv.load(fileName: '.env')"), 'main.dart must load .env');
  assert(rzpSvc.includes('RazorpayConfig.isConfigured') && rzpSvc.includes('openCheckout'), 'RazorpayPaymentService must guard placeholder keys and open Checkout');
});

runTest('8.2 Booking modal records real billing & commission split into earnings_transactions', () => {
  const modal = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/salon/widgets/customer_booking_modal.dart'), 'utf8');
  assert(modal.includes('Online (Razorpay)') && modal.includes('Cash at Salon'), 'Booking modal must offer Razorpay online & Cash options');
  assert(modal.includes("collection('earnings_transactions')"), 'Booking modal must write ledger doc to earnings_transactions');
  assert(modal.includes("'commissionAmount'") && modal.includes("'partnerNetAmount'") && modal.includes("'razorpayPaymentId'"), 'Booking modal must persist commission split & Razorpay Payment ID');
});

runTest('8.3 Customer transactions, Partner earnings & Manager dashboard show scoped billing', () => {
  const custTx = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/payments/screens/customer_transactions_screen.dart'), 'utf8');
  const custProf = fs.readFileSync(path.join(theSalonDir, 'lib/features/customer/profile/screens/profile_screen.dart'), 'utf8');
  const partnerEarn = fs.readFileSync(path.join(theSalonDir, 'lib/features/partner/earnings/screens/earnings_screen.dart'), 'utf8');
  const mgrDash = fs.readFileSync(path.join(theSalonDir, 'lib/features/branch_manager/dashboard/screens/branch_manager_dashboard_screen.dart'), 'utf8');
  assert(custTx.includes("where('customerId', isEqualTo: uid)"), 'CustomerTransactionsScreen must filter transactions by customerId');
  assert(custProf.includes('AppRoutes.customerTransactions'), 'Customer profile must link to Transactions & Receipts');
  assert(partnerEarn.includes("collection('earnings_transactions')") && partnerEarn.includes("collection('bookings')") && partnerEarn.includes('_matchesPartner'), 'Partner EarningsScreen must stream and merge live partner transactions & completed bookings');
  assert(mgrDash.includes('assignedSalonRevenue') && mgrDash.includes('assignedTransactions'), 'Manager dashboard must display assigned salon billing & transactions');
});

runTest('8.4 Branch Manager can create services for assigned salon & Firestore rules allow it', () => {
  const mgrState = fs.readFileSync(path.join(theSalonDir, 'lib/features/branch_manager/data/branch_manager_state.dart'), 'utf8');
  const mgrSrv = fs.readFileSync(path.join(theSalonDir, 'lib/features/branch_manager/services/screens/manager_services_screen.dart'), 'utf8');
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const mirroredRules = fs.readFileSync(path.join(theSalonDir, 'firestore.rules'), 'utf8');
  assert(mgrState.includes('createServiceForAssignedSalon'), 'BranchManagerState must provide createServiceForAssignedSalon');
  assert(mgrSrv.includes('_showCreateServiceSheet') && mgrSrv.includes('Add Service'), 'ManagerServicesScreen must expose service creation modal');
  assert(rules.includes('branch_managers/$(request.auth.uid)'), 'firestore.rules must permit assigned branch manager to write salon services');
  assert(rules === mirroredRules, 'thesalon/firestore.rules must match root firestore.rules');
});

runTest('8.5 Super Admin panel exposes /admin/earnings live ledger & navigation', () => {
  const constants = fs.readFileSync(path.join(theAdminDir, 'lib/constants.js'), 'utf8');
  const sidebar = fs.readFileSync(path.join(theAdminDir, 'components/layout/Sidebar.js'), 'utf8');
  const topbar = fs.readFileSync(path.join(theAdminDir, 'components/layout/Topbar.js'), 'utf8');
  const ctx = fs.readFileSync(path.join(theAdminDir, 'context/AdminContext.js'), 'utf8');
  const page = fs.readFileSync(path.join(theAdminDir, 'app/admin/earnings/page.js'), 'utf8');
  assert(constants.includes('/admin/earnings'), 'NAV_ITEMS must include /admin/earnings');
  assert(sidebar.includes('IndianRupee'), 'Sidebar must map IndianRupee icon');
  assert(topbar.includes('"/earnings"'), 'Topbar must title /admin/earnings');
  assert(ctx.includes('earnings_transactions') && ctx.includes('transactions,'), 'AdminContext must stream and expose earnings_transactions');
  assert(page.includes('Razorpay Payment ID') && page.includes('Partner Net Payout'), 'Earnings page must display Razorpay IDs and Partner Net Payouts');
});

// --------------------------------------------------------------------------
// TEST SUMMARY
// --------------------------------------------------------------------------
console.log(`\n========================================`);
console.log(`TEST RESULTS: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log(`========================================\n`);

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
