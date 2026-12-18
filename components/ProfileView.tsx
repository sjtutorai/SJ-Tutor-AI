
import React, { useState, useRef, useEffect } from 'react';
import { UserProfile } from '../types';
import { calculateTrialInfo } from './TrialTimerWidget';
import { StreakCalendarHeatmap } from './StreakCalendarHeatmap';
import { 
  User, 
  Phone, 
  School, 
  Camera, 
  Edit2, 
  Mail, 
  Zap, 
  GraduationCap, 
  CheckCircle, 
  Calendar, 
  Briefcase, 
  Layers, 
  BookOpen, 
  ArrowRight,
  Crown,
  Lock,
  Clock,
  BookMarked,
  FolderOpen,
  Trophy,
  Palette,
  Users,
  Coins,
  ShieldCheck
} from 'lucide-react';
import { HistoryItem } from '../types';
import { validateAndParsePhone, CountryPhone } from '../utils/phoneUtils';
import { 
  calculateProfileCompletion, 
  generateRegistrationNumber, 
  calculateGradeFromAge, 
  getMissingProfileFields,
  calculateProfileUpdateCooldown 
} from '../utils/profileUtils';
import { ProfileSavedItemsSection } from './ProfileSavedItemsSection';
import { StreakBadgePill } from './StreakTierBadge';
import { useGamification } from './GamificationContext';
import { ProfileGamificationTabs } from './ProfileGamificationTabs';
import { COSMETIC_CATALOG } from '../shared/gamificationConfig';
import { getStoreRewardById } from '../shared/rewardsCatalog';
import { EquippedAvatarCrest } from './RewardArtwork';
import { AppMode } from '../types';

interface ProfileViewProps {
  profile: UserProfile;
  email: string | null;
  onSave: (profile: UserProfile, redirect?: boolean) => void;
  isOnboarding?: boolean;
  onOpenUpgrade?: () => void;
  userUid?: string | null;
  onLoadItem?: (item: HistoryItem) => void;
  onNavigateMode?: (mode: AppMode) => void;
}

const STATE_DISTRICT_MAPPING: Record<string, string[]> = {
  'Andhra Pradesh': ['Alluri Sitharama Raju', 'Anakapalli', 'Anantapur', 'Annamayya', 'Bapatla', 'Chittoor', 'Dr. B.R. Ambedkar Konaseema', 'Eluru', 'Guntur', 'Kakinada', 'Krishna', 'Kurnool', 'NTR', 'Nandyal', 'Palnadu', 'Parvathipuram Manyam', 'Prakasam', 'Sri Potti Sriramulu Nellore', 'Sri Sathya Sai', 'Srikakulam', 'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'YSR Kadapa'],
  'Arunachal Pradesh': ['Anjaw', 'Changlang', 'Dibang Valley', 'East Kameng', 'East Siang', 'Kamle', 'Kra Daadi', 'Kurung Kumey', 'Lepa Rada', 'Lohit', 'Longding', 'Lower Dibang Valley', 'Lower Siang', 'Lower Subansiri', 'Namsai', 'Pakke Kessang', 'Papum Pare', 'Shi Yomi', 'Siang', 'Tawang', 'Tirap', 'Upper Siang', 'Upper Subansiri', 'West Kameng', 'West Siang'],
  'Assam': ['Bajali', 'Baksa', 'Barpeta', 'Biswanath', 'Bongaigaon', 'Cachar', 'Charaideo', 'Chirang', 'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh', 'Dima Hasao', 'Goalpara', 'Golaghat', 'Hailakandi', 'Hojai', 'Jorhat', 'Kamrup', 'Kamrup Metropolitan', 'Karbi Anglong', 'Karimganj', 'Kokrajhar', 'Lakhimpur', 'Majuli', 'Morigaon', 'Nagaon', 'Nalbari', 'Sivasagar', 'Sonitpur', 'South Salmara-Mankachar', 'Tinsukia', 'Udalguri', 'West Karbi Anglong'],
  'Bihar': ['Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad', 'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur', 'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran'],
  'Chhattisgarh': ['Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur', 'Bilaspur', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Gaurela-Pendra-Marwahi', 'Janjgir-Champa', 'Jashpur', 'Kabirdham', 'Kanker', 'Kondagaon', 'Korba', 'Koriya', 'Mahasamund', 'Manendragarh-Bharatpur-Chirmiri', 'Mohla-Manpur-Ambagarh Chowki', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Sakti', 'Sarangarh-Bilaigarh', 'Sukma', 'Surajpur', 'Surguja'],
  'Goa': ['North Goa', 'South Goa'],
  'Gujarat': ['Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch', 'Bhavnagar', 'Botad', 'Chhota Udepur', 'Dahod', 'Dang', 'Devbhumi Dwarka', 'Gandhinagar', 'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch', 'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal', 'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar', 'Tapi', 'Vadodara', 'Valsad'],
  'Haryana': ['Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', ' सिरसा', 'Sonipat', 'Yamunanagar'],
  'Himachal Pradesh': ['Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu', 'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'],
  'Jharkhand': ['Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum', 'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti', 'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu', 'Ramgarh', 'Ranchi', 'Sahibganj', 'Seraikela Kharsawan', 'Simdega', 'West Singhbhum'],
  'Karnataka': ['Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar', 'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada', 'Davangere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir'],
  'Kerala': ['Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta', 'Thiruvananthapuram', 'Thrissur', 'Wayanad'],
  'Madhya Pradesh': ['Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani', 'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara', 'Damoh', 'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior', 'Harda', 'Hoshangabad', 'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone', 'Mandla', 'Mandsaur', 'Morena', 'Narsinghpur', 'Neemuch', 'Niwari', 'Panna', 'Raisen', 'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore', 'Seoni', 'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri', 'Sidhi', 'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'],
  'Maharashtra': ['Ahmednagar', 'Akola', 'Amravati', 'Aurangabad', 'Beed', 'Bhandara', 'Buldhana', 'Chandrapur', 'Dhule', 'Gadchiroli', 'Gondia', 'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City', 'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Osmanabad', 'Palghar', 'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara', 'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal'],
  'Manipur': ['Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West', 'Jiribam', 'Kakching', 'Kamjong', 'Kangpokpi', 'Noney', 'Pherzawl', 'Senapati', 'Tamenglong', 'Tengnoupal', 'Thoubal', 'Ukhrul'],
  'Meghalaya': ['East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills', 'North Garo Hills', 'Ri Bhoi', 'South Garo Hills', 'South West Garo Hills', 'South West Khasi Hills', 'West Garo Hills', 'West Jaintia Hills', 'West Khasi Hills'],
  'Mizoram': ['Aizawl', 'Champhai', 'Hnahthial', 'Khawzawl', 'Kolasib', 'Lawngtlai', 'Lunglei', 'Mamit', 'Saiha', 'Saitual', 'Serchhip'],
  'Nagaland': ['Chümoukedima', 'Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung', 'Mon', 'Niuland', 'Noklak', 'Peren', 'Phek', 'Shamator', 'Tseminyü', 'Tuensang', 'Wokha', 'Zunheboto'],
  'Odisha': ['Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh', 'Cuttack', 'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur', 'Jajpur', 'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara', 'Kendujhar', 'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj', 'Nabarangpur', 'Nayagarh', 'Nuapada', 'Puri', 'Rayagada', 'Sambalpur', 'Sonepur', 'Sundargarh'],
  'Punjab': ['Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka', 'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandur', 'Kapurthala', 'Ludhiana', 'Malerkotla', 'Mansa', 'Moga', 'Muktsar', 'Pathankot', 'Patiala', 'Rupnagar', 'Sahibzada Ajit Singh Nagar', 'Sangrur', 'Shahid Bhagat Singh Nagar', 'Tarn Taran'],
  'Rajasthan': ['Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Dholpur', 'Dungarpur', 'Hanumangarh', 'Jaipur', 'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Karauli', 'Kota', 'Nagaur', 'Pali', 'Pratapgarh', 'Rajsamand', 'Sawai Madhopur', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'],
  'Sikkim': ['East Sikkim', 'North Sikkim', 'Pakyong', 'Soreng', 'South Sikkim', 'West Sikkim'],
  'Tamil Nadu': ['Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kancheepuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar'],
  'Telangana': ['Adilabad', 'Bhadradri Kothagudem', 'Hyderabad', 'Jagtial', 'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy', 'Karimnagar', 'Khammam', 'Kumuram Bheem Asifabad', 'Mahabubabad', 'Mahabubnagar', 'Mancherial', 'Medak', 'Medchal Malkajgiri', 'Mulugu', 'Nagarkurnool', 'Nalgonda', 'Narayanpet', 'Nirmal', 'Nizamabad', 'Peddapalli', 'Rajanna Sircilla', 'Rangareddy', 'Sangareddy', 'Siddipet', 'Suryapet', 'Vikarabad', 'Wanaparthy', 'Warangal Rural', 'Warangal Urban', 'Yadadri Bhuvanagiri'],
  'Tripura': ['Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala', 'South Tripura', 'Unakoti', 'West Tripura'],
  'Uttar Pradesh': ['Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya', 'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki', 'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah', 'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddh Nagar', 'Ghaziabad', 'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras', 'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi', 'Kushinagar', 'Lakhimpur Kheri', 'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau', 'Meerut', 'Mirzapur', 'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh', 'Prayagraj', 'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar', 'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur', 'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi'],
  'Uttarakhand': ['Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar', 'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal', 'Udham Singh Nagar', 'Uttarkashi'],
  'West Bengal': ['Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur', 'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong', 'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas', 'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman', 'Purba Medinipur', 'Purulia', 'South 24 Parganas', 'Uttar Dinajpur'],
  'Andaman and Nicobar Islands': ['Nicobar', 'North and Middle Andaman', 'South Andaman'],
  'Chandigarh': ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  'Delhi': ['Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi', 'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi', 'South West Delhi', 'West Delhi'],
  'Jammu and Kashmir': ['Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal', 'Jammu', 'Kathua', 'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama', 'Rajouri', 'Ramban', 'Reasi', 'Samba', 'Shopian', 'Srinagar', 'Udhampur'],
  'Ladakh': ['Kargil', 'Leh'],
  'Lakshadweep': ['Lakshadweep'],
  'Puducherry': ['Karaikal', 'Mahe', 'Puducherry', 'Yanam']
};

const INDIAN_STATES = Object.keys(STATE_DISTRICT_MAPPING).sort();

const INDIAN_SCHOOL_BOARDS = [
  'CBSE (Central Board of Secondary Education)',
  'ICSE (Council for the Indian School Certificate Examinations)',
  'NIOS (National Institute of Open Schooling)',
  'Andhra Pradesh - BIEAP / BSEAP',
  'Assam - AHSEC / SEBA',
  'Bihar - BSEB',
  'Chhattisgarh - CGBSE',
  'Goa - GBSHSE',
  'Gujarat - GSEB',
  'Haryana - HBSE',
  'Himachal Pradesh - HPBOSE',
  'Jammu & Kashmir - JKBOSE',
  'Jharkhand - JAC',
  'Karnataka - KSEEB / PUE',
  'Kerala - KBPE',
  'Madhya Pradesh - MPBSE',
  'Maharashtra - MSBSHSE',
  'Manipur - BSEM / COHSEM',
  'Meghalaya - MBOSE',
  'Mizoram - MBSE',
  'Nagaland - NBSE',
  'Odisha - CHSE / BSE',
  'Punjab - PSEB',
  'Rajasthan - BSER',
  'Tamil Nadu - TNSCERT',
  'Telangana - TS BIE / SSC',
  'Tripura - TBSE',
  'Uttar Pradesh - UPMSP',
  'Uttarakhand - UBSE',
  'West Bengal - WBBSE / WBCHSE',
  'International Baccalaureate (IB)',
  'IGCSE (Cambridge)'
];

const COMMON_SCHOOL_TYPES = [
  // Major Government School Chains
  'Kendriya Vidyalaya (KV)',
  'Jawahar Navodaya Vidyalaya (JNV)',
  'Kasturba Gandhi Balika Vidyalaya',
  'Government Senior Secondary School',
  'Government Model Sr. Sec. School',
  'Sainik School',
  'Army Public School',
  'Air Force School',
  'Navy Children School',
  'Railway Senior Secondary School',
  'Eklavya Model Residential School',
  'Atomic Energy Central School',
  
  // State Government & Local Bodies
  'Municipal Corporation School (MCD/BMC/etc.)',
  'Nagar Palika School',
  'Zilla Parishad School',
  'Prathmik Vidyalaya (Primary Government School)',
  'Madhyamik Vidyalaya (Secondary Government School)',
  
  // Famous Private/Semi-Private Chains
  'Delhi Public School (DPS)',
  'DAV Public School',
  'Ryan International School',
  'Amity International School',
  'St. Xavier\'s High School',
  'Loyola School',
  'Don Bosco School',
  'Carmel Convent School',
  'Vishwa Bharati Public School',
  'Podar International School',
  'The Heritage School',
  'Mount Carmel School',
  'Orchids The International School',
  
  // Institutional/Aided
  'Private Aided School',
  'Private Unaided School',
  'University Departmental School'
];

const ProfileView: React.FC<ProfileViewProps> = ({ 
  profile, 
  email, 
  onSave, 
  isOnboarding = false, 
  onOpenUpgrade,
  userUid,
  onLoadItem,
  onNavigateMode
}) => {
  const [isEditing, setIsEditing] = useState(isOnboarding);
  const [formData, setFormData] = useState<UserProfile>(profile);
  const [filteredSchools, setFilteredSchools] = useState<string[]>(COMMON_SCHOOL_TYPES);
  const [phoneInfo, setPhoneInfo] = useState<{ country?: CountryPhone, isValid: boolean, error?: string }>({ isValid: false });
  const [showCooldownModal, setShowCooldownModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'progress' | 'customize' | 'leaderboard' | 'saved' | 'details' | 'streak'>('all');
  const [savedItemsCount, setSavedItemsCount] = useState<number>(0);
  const { profile: gamificationProfile, levelInfo } = useGamification();

  const equippedRewards = gamificationProfile?.equippedRewards || {};
  const equippedTheme = COSMETIC_CATALOG.find(
    (c) => c.id === gamificationProfile?.equippedCosmetics?.profile_theme
  );
  const storeThemeGradient =
    equippedRewards.profile_theme === 'reward_festival_special_theme'
      ? 'from-amber-500 via-rose-600 to-indigo-800'
      : equippedRewards.profile_theme === 'reward_premium_themes'
      ? 'from-slate-900 via-indigo-700 to-blue-600'
      : equippedTheme?.previewClass || null;

  const equippedFrame = COSMETIC_CATALOG.find(
    (c) => c.id === gamificationProfile?.equippedCosmetics?.profile_frame
  );
  const storeFrameClass =
    equippedRewards.profile_frame === 'reward_profile_frames'
      ? 'from-blue-500 via-indigo-500 to-amber-400 ring-2 ring-amber-400/70'
      : equippedFrame?.previewClass || null;

  const equippedAccessory = COSMETIC_CATALOG.find(
    (c) => c.id === gamificationProfile?.equippedCosmetics?.avatar_accessory
  );
  const hasRoyalCrown = equippedRewards.avatar_accessory === 'reward_royal_crown';
  const hasNameEffect = equippedRewards.name_effect === 'reward_name_effects';
  const equippedTitleMeta = equippedRewards.title
    ? getStoreRewardById(equippedRewards.title)
    : undefined;
  const equippedBadgeMeta = equippedRewards.badge
    ? getStoreRewardById(equippedRewards.badge)
    : undefined;
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cooldownInfo = calculateProfileUpdateCooldown(profile);
  const isPremium = Boolean(profile.planType && profile.planType !== 'Free');
  const canEdit = isOnboarding || cooldownInfo.canUpdate || isPremium;

  useEffect(() => {
    if (isOnboarding) {
      setIsEditing(true);
    }
    // Update local form state if prop changes
    setFormData(profile);
    
    // Initial validation of phone number
    if (profile.phoneNumber) {
      const result = validateAndParsePhone(profile.phoneNumber);
      setPhoneInfo({
        country: result.country,
        isValid: result.isValid,
        error: result.error
      });
    }
  }, [isOnboarding, profile]);

  const ALL_SCHOOLS = [
    ...COMMON_SCHOOL_TYPES,
    ...INDIAN_SCHOOL_BOARDS
  ];

  // Sample mapping for district-specific schools to demonstrate contextual filtering
  const DISTRICT_SCHOOLS: Record<string, string[]> = {
    'New Delhi': ['Sanskriti School', 'Modern School Barakhamba', 'Springdales School', 'Mount St Mary\'s', 'Vasant Valley School', 'DPS RK Puram', 'The Mother\'s International School'],
    'Mumbai City': ['Cathedral and John Connon School', 'Jamnabai Narsee School', 'Campion School', 'Don Bosco High School', 'St. Mary\'s School', 'The Cathedral & John Connon School'],
    'Bengaluru Urban': ['The Valley School', 'Mallya Aditi International School', 'Bishop Cotton Boys\' High School', 'National Public School Indiranagar', 'Inventure Academy'],
    'Patna': ['St. Michael\'s High School', 'Loyola High School', 'Notre Dame Academy', 'Delhi Public School Patna', 'Don Bosco Academy'],
    'Jaipur': ['Maharani Gayatri Devi Girls\' Public School', 'St. Xavier\'s Senior Secondary School', 'Sanskar School', 'Neerja Modi School'],
    'Pune': ['The Bishop\'s School', 'St. Mary\'s School', 'Loyola High School', 'Symbiosis International School'],
    'Hyderabad': ['The Hyderabad Public School', 'Chirec International School', 'Gitanjali Senior School'],
  };

  const handleInputChange = (field: keyof UserProfile, value: string) => {
    setFormData(prev => {
      const updated = { ...prev, [field]: value };
      
      // Auto-generate or update registration number
      if (field === 'displayName' || field === 'dob') {
        updated.registrationNumber = generateRegistrationNumber(updated);
      }
      
      // Auto-calculate grade based on age
      if (field === 'dob' && value) {
        const calculatedGrade = calculateGradeFromAge(value);
        if (calculatedGrade) {
          updated.grade = calculatedGrade;
        }
      }

      // Reset district if state changes
      if (field === 'state') {
        updated.district = '';
      }

      // School filtering logic
      if (field === 'institution' || field === 'district') {
        const currentDistrict = field === 'district' ? value : updated.district;
        const currentInput = field === 'institution' ? value : (field === 'district' ? '' : updated.institution);

        let contextSchools = [...ALL_SCHOOLS];
        if (currentDistrict && DISTRICT_SCHOOLS[currentDistrict]) {
          contextSchools = [...DISTRICT_SCHOOLS[currentDistrict], ...ALL_SCHOOLS];
        }

        if (currentInput.length > 0) {
          const searchTerm = currentInput.toUpperCase();
          const filtered = contextSchools.filter(school => 
            school.toUpperCase().includes(searchTerm)
          );
          setFilteredSchools(filtered.length > 0 ? filtered : contextSchools);
        } else {
          setFilteredSchools(contextSchools);
        }
      }
      
      return updated;
    });
    
    if (field === 'phoneNumber') {
      const result = validateAndParsePhone(value);
      setPhoneInfo({
        country: result.country,
        isValid: result.isValid,
        error: result.error
      });
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, photoURL: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    if (!canEdit) {
      setShowCooldownModal(true);
      return;
    }
    onSave({ ...formData, hasCompletedOnboarding: true, lastProfileUpdate: Date.now() }, true);
    if (!isOnboarding) {
      setIsEditing(false);
    }
  };

  const handleCancel = () => {
    setFormData(profile);
    setIsEditing(false);
  };

  const completionPercentage = calculateProfileCompletion(formData);
  const incompletePercentage = 100 - completionPercentage;
  const missingFields = getMissingProfileFields(formData);

  return (
    <div className={`space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 ${isOnboarding ? 'py-4' : ''}`}>
      
      {isOnboarding && !profile.isRegisteredInFirestore && (
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-slate-800 dark:text-white mb-2">Welcome to SJ Tutor AI!</h1>
          <p className="text-slate-500 dark:text-slate-400 max-w-lg mx-auto">Let&apos;s build your academic profile to personalize your AI tutor and study materials.</p>
        </div>
      )}

      {/* Cooldown Alert Banner for Free Accounts */}
      {!isOnboarding && !cooldownInfo.canUpdate && (
        <div className="bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-top-4 duration-500 shadow-2xs">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-700/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-amber-900 dark:text-amber-200 text-sm">
                  Profile Update Cooldown ({cooldownInfo.cooldownDays} Days)
                </h4>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-200/70 dark:bg-amber-900/80 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full">
                  {cooldownInfo.isLowCompletion ? '≤30% Incomplete Rule (3 Days)' : 'Free Tier (7 Days)'}
                </span>
              </div>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-1 leading-relaxed">
                Free tier profiles can be updated once every {cooldownInfo.cooldownDays} days. Your next edit unlocks on{' '}
                <span className="font-bold">{cooldownInfo.nextAvailableDate?.toLocaleDateString()}</span> (in ~{cooldownInfo.remainingDays} day{cooldownInfo.remainingDays > 1 ? 's' : ''}).
              </p>
            </div>
          </div>
          {onOpenUpgrade && (
            <button 
              onClick={onOpenUpgrade}
              className="w-full sm:w-auto shrink-0 flex items-center justify-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-amber-600/20 hover:scale-105 active:scale-95"
            >
              <Crown className="w-4 h-4 fill-amber-300" />
              Upgrade to Edit Anytime
            </button>
          )}
        </div>
      )}

      {/* Completion Banner */}
      {incompletePercentage > 0 && !isOnboarding && !profile.isRegisteredInFirestore && !profile.hasCompletedOnboarding && (
        <div className="bg-primary-50 dark:bg-primary-900/10 border border-primary-100 dark:border-primary-800 rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top-4 duration-500">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-white dark:border-slate-800 shadow-sm flex items-center justify-center bg-white dark:bg-slate-900 relative">
               <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90 overflow-visible">
                <circle cx="20" cy="20" r="17" fill="transparent" stroke="currentColor" strokeWidth="3" className="text-slate-100 dark:text-slate-800" />
                <circle
                  cx="20" cy="20" r="17" fill="transparent" stroke="currentColor" strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={106.81}
                  strokeDashoffset={106.81 - (106.81 * completionPercentage) / 100}
                  className="text-primary-500"
                />
               </svg>
               <span className="absolute text-[10px] font-bold text-primary-700 dark:text-primary-400">{completionPercentage}%</span>
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Perfect your profile!</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">Your profile is <span className="font-bold text-primary-600 dark:text-primary-400">{incompletePercentage}% incomplete</span>. Fill in all details for better AI personalization.</p>
              
              {missingFields.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                   <span className="text-[10px] text-slate-400 font-medium">Missing:</span>
                   {missingFields.slice(0, 3).map((field) => (
                     <span key={field} className="text-[10px] bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                       {field}
                     </span>
                   ))}
                   {missingFields.length > 3 && (
                     <span className="text-[10px] text-slate-400">+{missingFields.length - 3} more</span>
                   )}
                </div>
              )}
            </div>
          </div>
          <button 
            onClick={() => {
              if (canEdit) {
                setIsEditing(true);
              } else {
                setShowCooldownModal(true);
              }
            }}
            className="hidden sm:flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-primary-500/20"
          >
            Complete Now
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        
        {/* Left Column: Identity Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center text-center lg:sticky lg:top-24 overflow-hidden relative">
           {storeThemeGradient && (
             <div className={`absolute top-0 inset-x-0 h-2.5 bg-gradient-to-r ${storeThemeGradient} pointer-events-none`} />
           )}
           <div className="relative group mb-4 mt-1">
              {hasRoyalCrown && (
                <div
                  className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-yellow-600 text-white shadow-md flex items-center justify-center border-2 border-white dark:border-slate-900"
                  title="Royal Crown Equipped"
                >
                  <Crown className="w-4 h-4 fill-current" />
                </div>
              )}
              <div className={`w-32 h-32 rounded-full shadow-md bg-white dark:bg-slate-800 flex items-center justify-center overflow-hidden relative ${
                storeFrameClass ? `p-1 bg-gradient-to-tr ${storeFrameClass}` : 'border-4 border-primary-50 dark:border-slate-700'
              }`}>
                {equippedRewards.avatar ? (
                  <EquippedAvatarCrest
                    equippedAvatarId={equippedRewards.avatar}
                    variantId={gamificationProfile?.selectedAvatarVariant}
                    sizeClass="w-full h-full"
                  />
                ) : formData.photoURL ? (
                  <img src={formData.photoURL} alt="Profile" className="w-full h-full object-cover rounded-full" />
                ) : (
                  <User className="w-12 h-12 text-slate-300" />
                )}
                
                {/* Completion Progress Overlay */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90 overflow-visible">
                    <circle
                      cx="64"
                      cy="64"
                      r="60"
                      fill="transparent"
                      stroke="currentColor"
                      strokeWidth="4"
                      className="text-slate-100/30"
                    />
                    <circle
                      cx="64"
                      cy="64"
                      r="60"
                      fill="transparent"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={376.99}
                      strokeDashoffset={376.99 - (376.99 * completionPercentage) / 100}
                      className={`${completionPercentage === 100 ? 'text-emerald-500' : 'text-primary-500'} transition-all duration-1000 ease-out`}
                    />
                  </svg>
                  <div className="absolute bottom-1 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm px-2 py-0.5 rounded-full border border-slate-100 dark:border-slate-700 shadow-sm">
                    <span className={`text-[10px] font-bold ${completionPercentage === 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary-600 dark:text-primary-400'}`}>
                      {completionPercentage}%
                    </span>
                  </div>
                </div>
              </div>
              {isEditing && (
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-1 right-1 p-2 bg-primary-600 text-white rounded-full hover:bg-primary-700 shadow-md transition-colors transform hover:scale-110"
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                accept="image/*" 
                className="hidden" 
              />
            </div>
            
            <h2 className={`text-xl font-bold ${
              hasNameEffect
                ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-500 bg-clip-text text-transparent'
                : 'text-slate-800 dark:text-white'
            }`}>
              {formData.displayName || 'Scholar'}
            </h2>
            {equippedTitleMeta?.titleBadgeText && (
              <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
                <Crown className="w-3 h-3" />
                <span>{equippedTitleMeta.titleBadgeText}</span>
              </div>
            )}
            {(formData.isDemoAccount || formData.accountType === 'official_demo') && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Official Demo Account</span>
              </div>
            )}
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold font-mono bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                Lv.{levelInfo.level} • {levelInfo.rank}
              </span>
              {equippedBadgeMeta?.badgeDisplayLabel && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                  {equippedBadgeMeta.badgeDisplayLabel}
                </span>
              )}
              {equippedAccessory && (
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold text-white bg-gradient-to-r ${equippedAccessory.previewClass}`}>
                  {equippedAccessory.name}
                </span>
              )}
            </div>
            {formData.registrationNumber && (
              <div className="mt-1.5 px-3 py-1 bg-white dark:bg-slate-800 rounded-full border border-slate-100 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-1.5">ID:</span>
                <code className="text-xs font-bold text-slate-600 dark:text-slate-300 font-mono tracking-tighter">{formData.registrationNumber}</code>
              </div>
            )}
            <div className="flex items-center gap-1.5 text-slate-500 text-sm mt-2 mb-2">
               <Mail className="w-3.5 h-3.5" />
               <span className="truncate max-w-[200px]">{email}</span>
            </div>
            {formData.supportEmail && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                Support contact: <span className="font-medium text-slate-700 dark:text-slate-300">{formData.supportEmail}</span>
              </div>
            )}

            <div className="w-full border-t border-slate-100 dark:border-slate-800 pt-4 mb-4">
               <div className="flex justify-between text-sm mb-2">
                 <span className="text-slate-500 dark:text-slate-400">Status</span>
                 <span className="font-semibold text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded text-xs">Active</span>
               </div>
               <div className="flex justify-between text-sm mb-2">
                 <span className="text-slate-500 dark:text-slate-400">Plan</span>
                 <span className="font-semibold px-2 py-0.5 rounded text-xs text-primary-600 dark:text-primary-300 bg-primary-50 dark:bg-primary-950/50">
                    {formData.isGoogleFreeYear && formData.planType === 'Achiever'
                      ? `Achiever Plan (1 Yr Free • ${calculateTrialInfo(formData).days}d left)`
                      : formData.planType && formData.planType !== 'Free'
                      ? `${formData.planType} Plan`
                      : !calculateTrialInfo(formData).isExpired
                      ? "10-Day Free Trial"
                      : "Free Tier (100 Credits)"}
                 </span>
               </div>
               <div className="flex justify-between text-sm items-center mb-2">
                 <span className="text-slate-500 dark:text-slate-400">Daily Streak</span>
                 <StreakBadgePill streakCount={formData.streak ?? 0} size="sm" showLabel={true} />
               </div>
               <div className="flex justify-between text-sm items-center mb-2">
                 <span className="text-slate-500 dark:text-slate-400">XP &amp; Coins</span>
                 <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs font-bold">
                   <span className="text-indigo-600 dark:text-indigo-400">
                     {(gamificationProfile?.totalXP || 0).toLocaleString()} XP
                   </span>
                   <span className="text-slate-300 dark:text-slate-600">•</span>
                   <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                     <Coins className="w-3 h-3" />
                     {(gamificationProfile?.availableCoins || 0).toLocaleString()}
                   </span>
                 </div>
               </div>
               <div className="flex justify-between text-sm mb-2">
                 <span className="text-slate-500 dark:text-slate-400">Profile Edits</span>
                 <span className={`font-semibold px-2 py-0.5 rounded text-xs flex items-center gap-1 ${
                   isPremium 
                     ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60' 
                     : cooldownInfo.canUpdate 
                     ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50' 
                     : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                 }`}>
                   {isPremium ? (
                     <><Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Unlimited</>
                   ) : cooldownInfo.canUpdate ? (
                     <><CheckCircle className="w-2.5 h-2.5 text-emerald-500" /> Available</>
                   ) : (
                     <><Clock className="w-2.5 h-2.5 text-amber-500" /> {cooldownInfo.remainingDays}d left</>
                   )}
                 </span>
               </div>
               <div className="flex justify-between text-sm items-center mt-2.5 p-2 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/20 dark:to-teal-950/20 rounded-lg">
                 <span className="text-slate-500 font-medium">Credits</span>
                 <div className="flex items-center gap-1 font-extrabold text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-950 px-2 py-0.5 rounded text-xs">
                    <Zap className="w-3 h-3 fill-emerald-400 text-emerald-500 animate-pulse" />
                    {!calculateTrialInfo(formData).isExpired ? "Unlimited Access (Trial)" : `${formData.credits ?? 100} Credits`}
                 </div>
               </div>

               <div className="flex justify-between text-sm items-center mt-2 p-2 bg-slate-50 dark:bg-slate-900/40 rounded-lg border border-slate-100 dark:border-slate-800">
                 <span className="text-slate-500 font-medium">Saved Items</span>
                 <button
                   onClick={() => {
                     setActiveTab('saved');
                     const el = document.getElementById('profile-saved-items');
                     el?.scrollIntoView({ behavior: 'smooth' });
                   }}
                   className="flex items-center gap-1 font-extrabold text-primary-600 dark:text-primary-400 bg-white dark:bg-slate-900 border border-primary-100 dark:border-primary-950 px-2 py-0.5 rounded text-xs hover:bg-primary-50 transition-colors cursor-pointer"
                 >
                   <BookMarked className="w-3 h-3 text-primary-500" />
                   <span>{savedItemsCount} {savedItemsCount === 1 ? 'Item' : 'Items'}</span>
                 </button>
               </div>
               
               {formData.emblems && formData.emblems.length > 0 && (
                 <div className="w-full border-t border-slate-100 pt-3 mt-3 text-left">
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Unlocked Emblems</p>
                   <div className="flex flex-wrap gap-1.5">
                     {formData.emblems.map((emb, idx) => (
                       <span key={idx} className="text-[11px] bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 px-2 py-0.5 rounded-xl border border-violet-100 dark:border-violet-900/60 font-semibold flex items-center gap-1" title={emb}>
                         {emb}
                       </span>
                     ))}
                   </div>
                 </div>
               )}
               
            </div>

            {!isOnboarding && !isEditing ? (
              canEdit ? (
                <button 
                  onClick={() => setIsEditing(true)}
                  className="w-full py-2.5 bg-slate-800 text-white rounded-xl font-medium hover:bg-slate-900 transition-colors shadow-lg shadow-slate-900/10 flex items-center justify-center gap-2"
                >
                  <Edit2 className="w-4 h-4" />
                  Edit Profile
                </button>
              ) : (
                <div className="w-full space-y-2">
                  <button 
                    onClick={() => setShowCooldownModal(true)}
                    className="w-full py-2.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 shadow-xs"
                    title="Profile updates on Free tier have a cooldown period"
                  >
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Edit in {cooldownInfo.remainingDays} Day{cooldownInfo.remainingDays > 1 ? 's' : ''}
                  </button>
                  {onOpenUpgrade && (
                    <button
                      onClick={onOpenUpgrade}
                      className="w-full py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      Upgrade to Edit Anytime
                    </button>
                  )}
                </div>
              )
            ) : isEditing && !isOnboarding && (
              <div className="w-full grid grid-cols-2 gap-3">
                 <button 
                  onClick={handleCancel}
                  className="py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSave}
                  className="py-2.5 bg-primary-600 text-white rounded-xl font-medium hover:bg-primary-700 transition-colors shadow-md"
                >
                  Save
                </button>
              </div>
            )}

            {!isOnboarding && !isEditing && (
              <div className="w-full mt-2.5 space-y-2">
                {onNavigateMode && (
                  <button
                    type="button"
                    onClick={() => onNavigateMode(AppMode.REWARDS)}
                    className="w-full py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 dark:text-indigo-300 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    <span>Open SJ Rewards Store</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setActiveTab('saved');
                    const el = document.getElementById('profile-saved-items');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="w-full py-2 px-3 bg-slate-50 hover:bg-primary-50 text-slate-700 hover:text-primary-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-primary-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-primary-500" />
                  Browse Saved Items ({savedItemsCount})
                </button>
              </div>
            )}
        </div>

        {/* Right Column: Details Forms & Saved Items */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Navigation Filter Tabs */}
          {!isOnboarding && (
            <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Overview & All
              </button>
              <button
                onClick={() => setActiveTab('progress')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'progress'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                Progress &amp; Badges
              </button>
              <button
                onClick={() => setActiveTab('customize')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'customize'
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                Customize
              </button>
              <button
                onClick={() => setActiveTab('leaderboard')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'leaderboard'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Leaderboards
              </button>
              <button
                onClick={() => setActiveTab('saved')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${
                  activeTab === 'saved'
                    ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5 text-primary-500" />
                Saved Items ({savedItemsCount})
              </button>
              <button
                onClick={() => setActiveTab('details')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'details'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Profile Details
              </button>
              <button
                onClick={() => setActiveTab('streak')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'streak'
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Streak &amp; Habits</span>
              </button>
            </div>
          )}

          {/* Integrated Gamification Tabs (Progress & Badges / Customize / Leaderboards) */}
          {!isOnboarding && (activeTab === 'progress' || activeTab === 'customize' || activeTab === 'leaderboard') && (
            <ProfileGamificationTabs activeSubTab={activeTab} />
          )}

          {/* Form Sections (visible when on All or Details tab) */}
          {(activeTab === 'all' || activeTab === 'details') && (
            <>
          
          {/* Section 1: Personal Details */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-5 sm:p-8">
             <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
               <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center">
                 <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
               </div>
               <div>
                  <h3 className="text-lg font-bold text-slate-800 dark:text-white">Personal Details</h3>
                  <p className="text-sm text-slate-400">Your basic information</p>
               </div>
             </div>
             
             <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Full Name</label>
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={formData.displayName}
                    onChange={(e) => handleInputChange('displayName', e.target.value)}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                    placeholder="e.g. John Doe"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <span>Date of Birth</span>
                    {formData.dobIsDemoData && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        DEMO DATA
                      </span>
                    )}
                  </label>
                  <div className="relative">
                     <Calendar className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                       type="date"
                       disabled={!isEditing}
                       value={formData.dob || ''}
                       onChange={(e) => handleInputChange('dob', e.target.value)}
                       className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                     />
                  </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">State</label>
                  <div className="relative">
                     <Layers className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                      type="text"
                      list="states-list"
                      disabled={!isEditing}
                      value={formData.state || ''}
                      onChange={(e) => handleInputChange('state', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                      placeholder="Select or type your State"
                    />
                    <datalist id="states-list">
                      {INDIAN_STATES.map(s => <option key={s} value={s} />)}
                    </datalist>
                  </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">District</label>
                  <div className="relative">
                     <Briefcase className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                      type="text"
                      list="districts-list"
                      disabled={!isEditing}
                      value={formData.district || ''}
                      onChange={(e) => handleInputChange('district', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                      placeholder={formData.state ? "Select or type your District" : "Select State first"}
                    />
                    <datalist id="districts-list">
                      {(formData.state && STATE_DISTRICT_MAPPING[formData.state]) ? (
                        STATE_DISTRICT_MAPPING[formData.state].map(d => <option key={d} value={d} />)
                      ) : (
                        <option value="Please select a state first" />
                      )}
                    </datalist>
                  </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">About Me (Bio)</label>
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={formData.bio}
                    onChange={(e) => handleInputChange('bio', e.target.value)}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                    placeholder="e.g. Aspiring Physicist"
                  />
                </div>
             </div>
          </div>

          {/* Section 2: Account & Academic */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-5 sm:p-8">
             <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
               <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-950/50 flex items-center justify-center">
                 <Briefcase className="w-5 h-5 text-purple-600 dark:text-purple-400" />
               </div>
               <div>
                  <h3 className="text-lg font-bold text-slate-800 dark:text-white">Academic & Contact</h3>
                  <p className="text-sm text-slate-400">School and communication info</p>
               </div>
             </div>

             <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex justify-between items-center">
                    School Selection
                    <span className="text-[10px] text-primary-500 dark:text-primary-400 lowercase font-normal">Search by name ↓</span>
                  </label>
                  <div className="relative">
                     <School className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                      type="text"
                      list="school-list"
                      disabled={!isEditing}
                      value={formData.institution}
                      onChange={(e) => handleInputChange('institution', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                      placeholder="Type School name... (If not present, type yours)"
                    />
                    <datalist id="school-list">
                      {filteredSchools.map((type, idx) => (
                        <option key={`type-${idx}`} value={type} />
                      ))}
                    </datalist>
                  </div>
                  {!formData.institution && isEditing && (
                    <p className="text-[10px] text-slate-400 px-1 italic">
                      Type the first letter to see suggestions. If your school isn&apos;t listed, feel free to type its full name.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Class / Grade</label>
                  <div className="relative">
                     <GraduationCap className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                      type="text"
                      disabled={true}
                      value={formData.grade || ''}
                      className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 shadow-sm rounded-xl outline-none transition-all opacity-80 text-slate-900 dark:text-white cursor-not-allowed"
                      placeholder="e.g. 10th Grade"
                    />
                  </div>
                  {isEditing && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium px-1 mt-1">
                      Grade cannot be altered directly. Please update your <strong>Date of Birth</strong> to calculate your Academic Grade.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Academic Board</label>
                  <div className="relative">
                     <BookOpen className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <input
                      type="text"
                      list="board-list"
                      disabled={!isEditing}
                      value={formData.board || ''}
                      onChange={(e) => handleInputChange('board', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white"
                      placeholder="e.g. CBSE / ICSE / State Board"
                    />
                    <datalist id="board-list">
                      {INDIAN_SCHOOL_BOARDS.map(b => <option key={b} value={b} />)}
                    </datalist>
                  </div>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex flex-wrap items-center gap-2">
                    <span>Phone Number</span>
                    {formData.phoneIsUnverifiedPlaceholder && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        Unverified Test Placeholder • No OTP/SMS
                      </span>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <div className="absolute left-3 top-3.5 flex items-center gap-2 pointer-events-none">
                        {phoneInfo.country ? (
                           <span className="text-lg leading-none">{phoneInfo.country.flag}</span>
                        ) : (
                           <Phone className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <input
                        type="tel"
                        disabled={!isEditing}
                        value={formData.phoneNumber}
                        onChange={(e) => handleInputChange('phoneNumber', e.target.value)}
                        className={`w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 text-slate-900 dark:text-white ${
                          formData.phoneNumber && !phoneInfo.isValid ? 'border-red-300 dark:border-red-700 focus:ring-red-200' : 'border-slate-200 dark:border-slate-700'
                        }`}
                        placeholder="e.g. +91 9876543210"
                      />
                      {phoneInfo.isValid && !formData.phoneIsUnverifiedPlaceholder && (
                        <CheckCircle className="absolute right-3 top-3.5 w-5 h-5 text-emerald-500" />
                      )}
                    </div>
                  </div>

                  {formData.phoneNumber && (
                    <div className="flex items-center justify-between mt-1 px-1">
                      {phoneInfo.country ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{phoneInfo.country.name}</span>
                          <span>•</span>
                          <span>{phoneInfo.country.callingCode}</span>
                          <span>•</span>
                          <span>{phoneInfo.country.minDigits}-{phoneInfo.country.maxDigits} digits</span>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">Type country code (e.g. +91)</div>
                      )}
                      
                      {!phoneInfo.isValid && (
                        <span className="text-xs text-red-500 font-medium">Invalid number format</span>
                      )}
                    </div>
                  )}
                </div>
             </div>
          </div>

          {/* Section 3: Learning Preferences */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-5 sm:p-8">
             <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
               <div className="flex items-center gap-3">
                 <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center">
                   <Layers className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                 </div>
                 <div>
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white">Learning Preferences</h3>
                    <p className="text-sm text-slate-400">Customize your AI experience</p>
                 </div>
               </div>
               
               {/* Learning Preference Completion Badge */}
               <div className={`flex flex-col items-end gap-1 ${isOnboarding ? 'hidden' : ''}`}>
                 <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${formData.learningGoal ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/60' : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 border border-amber-100 dark:border-amber-800/60'}`}>
                    {formData.learningGoal ? 'Preference Complete' : 'Preference Incomplete'}
                 </span>
                 {!formData.learningGoal && (
                   <span className="text-[10px] font-medium text-primary-500 animate-pulse">
                     +{(!formData.learningGoal ? 5 : 0)}% Gain available
                   </span>
                 )}
               </div>
             </div>

             <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Main Learning Goal</label>
                  <textarea
                    disabled={!isEditing}
                    value={formData.learningGoal || ''}
                    onChange={(e) => handleInputChange('learningGoal', e.target.value)}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 resize-none min-h-[80px] text-slate-900 dark:text-white"
                    placeholder="e.g. Prepare for finals and improve my understanding of Quantum Physics."
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Preferred Learning Style</label>
                  <div className="relative">
                     <BookOpen className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                     <select
                        disabled={!isEditing}
                        value={formData.learningStyle || 'Visual'}
                        onChange={(e) => handleInputChange('learningStyle', e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all disabled:opacity-70 disabled:bg-white dark:disabled:bg-slate-800/70 appearance-none text-slate-900 dark:text-white"
                      >
                        <option value="Visual">Visual (Images, Diagrams)</option>
                        <option value="Auditory">Auditory (Listening, Discussing)</option>
                        <option value="Reading/Writing">Reading & Writing</option>
                        <option value="Kinesthetic">Kinesthetic (Hands-on)</option>
                      </select>
                  </div>
                </div>
             </div>
          </div>
          </>
          )}

          {/* Section 4: Saved Items & Study Materials from Firestore */}
          {(activeTab === 'all' || activeTab === 'saved') && (
            <ProfileSavedItemsSection
              userUid={userUid}
              profile={formData}
              email={email}
              onLoadItem={onLoadItem}
              onItemsCountChange={setSavedItemsCount}
            />
          )}

          {/* 30-Day Streak Activity Calendar & Streak Freeze Shop */}
          {!isOnboarding && (activeTab === 'all' || activeTab === 'streak') && (
            <StreakCalendarHeatmap 
              profile={formData} 
              onProfileUpdate={onSave} 
            />
          )}

          {isOnboarding && (
            <div className="flex justify-end pt-4">
              <button 
                onClick={handleSave}
                className="px-8 py-3.5 bg-primary-600 text-white rounded-xl font-bold hover:bg-primary-700 transition-colors shadow-lg shadow-primary-500/20 flex items-center gap-2"
              >
                Complete Setup
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}

        </div>
      </div>

      {/* Cooldown Information & Upsell Modal */}
      {showCooldownModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative animate-in zoom-in-95 space-y-5 text-center border border-slate-200 dark:border-slate-700">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center mx-auto text-amber-500 shadow-sm">
              <Lock className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">Profile Update Cooldown</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Free tier accounts can update profile details once every <span className="font-bold text-slate-900 dark:text-white">{cooldownInfo.cooldownDays} days</span> {cooldownInfo.isLowCompletion ? '(reduced to 3 days since profile is ≤30% complete)' : '(standard 7 days)'}.
              </p>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 font-medium">
                Next update unlocks on <span className="font-bold">{cooldownInfo.nextAvailableDate?.toLocaleDateString()}</span> (in ~{cooldownInfo.remainingDays} day{cooldownInfo.remainingDays > 1 ? 's' : ''}).
              </div>
            </div>
            <div className="pt-2 space-y-2.5">
              {onOpenUpgrade && (
                <button
                  onClick={() => {
                    setShowCooldownModal(false);
                    onOpenUpgrade();
                  }}
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Crown className="w-4 h-4 fill-amber-300" />
                  Upgrade to Edit Whenever You Want
                </button>
              )}
              <button
                onClick={() => setShowCooldownModal(false)}
                className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileView;

