
import { UserProfile } from '../types';

export const calculateProfileCompletion = (profile?: UserProfile | null): number => {
  if (!profile) return 0;

  if (profile.isDemoAccount || profile.accountType === 'official_demo') {
    let demoCompletion = 0;
    if (profile.displayName && profile.displayName.trim().length >= 2) demoCompletion += 15;
    if (profile.photoURL && profile.photoURL.trim().length > 0) demoCompletion += 15;
    if (profile.institution && profile.institution.trim().length > 0) demoCompletion += 15;
    if (profile.state && profile.state.trim().length > 0) demoCompletion += 10;
    if (profile.district && profile.district.trim().length > 0) demoCompletion += 10;
    if (profile.bio && profile.bio.trim().length >= 3) demoCompletion += 15;
    if (profile.academicProfile || profile.grade) demoCompletion += 10;
    if (profile.learningGoal || profile.learningStyle) demoCompletion += 10;
    return Math.min(100, demoCompletion);
  }

  let completion = 0;
  
  if (profile.displayName && profile.displayName.trim().length >= 2) completion += 10;
  if (profile.photoURL && profile.photoURL.trim().length > 0) completion += 10;
  if (profile.dob && profile.dob.trim().length > 0) completion += 10;
  if (profile.institution && profile.institution.trim().length > 0) completion += 10;
  if (profile.grade && profile.grade.trim().length > 0) completion += 10;
  if (profile.board && profile.board.trim().length > 0) completion += 5;
  if (profile.state && profile.state.trim().length > 0) completion += 5;
  if (profile.district && profile.district.trim().length > 0) completion += 5;
  if (profile.bio && profile.bio.trim().length >= 3) completion += 10;
  if (profile.phoneNumber && profile.phoneNumber.trim().length >= 5) completion += 15;
  if (profile.learningGoal && profile.learningGoal.trim().length > 0) completion += 5;
  if (profile.learningStyle && profile.learningStyle.trim().length > 0) completion += 5;
  
  return Math.min(100, completion);
};

export const getMissingProfileFields = (profile?: UserProfile | null): string[] => {
  if (!profile) {
    return [
      "Full Name", "Profile Photo", "Date of Birth", "School/Institution",
      "Class/Grade", "Board", "State", "District", "About Me",
      "Phone Number", "Learning Goal", "Learning Style"
    ];
  }

  if (profile.isDemoAccount || profile.accountType === 'official_demo') {
    const missingDemo: string[] = [];
    if (!profile.displayName || profile.displayName.trim().length < 2) missingDemo.push("Full Name");
    if (!profile.photoURL || profile.photoURL.trim().length === 0) missingDemo.push("Profile Photo");
    if (!profile.institution || profile.institution.trim().length === 0) missingDemo.push("School/Institution");
    if (!profile.state || profile.state.trim().length === 0) missingDemo.push("State");
    if (!profile.district || profile.district.trim().length === 0) missingDemo.push("District");
    if (!profile.bio || profile.bio.trim().length < 3) missingDemo.push("About Me");
    if (!profile.academicProfile && !profile.grade) missingDemo.push("Academic Profile");
    if (!profile.learningGoal && !profile.learningStyle) missingDemo.push("Learning Preferences");
    return missingDemo;
  }

  const missing: string[] = [];
  
  if (!profile.displayName || profile.displayName.trim().length < 2) missing.push("Full Name");
  if (!profile.photoURL || profile.photoURL.trim().length === 0) missing.push("Profile Photo");
  if (!profile.dob || profile.dob.trim().length === 0) missing.push("Date of Birth");
  if (!profile.institution || profile.institution.trim().length === 0) missing.push("School/Institution");
  if (!profile.grade || profile.grade.trim().length === 0) missing.push("Class/Grade");
  if (!profile.board || profile.board.trim().length === 0) missing.push("Board");
  if (!profile.state || profile.state.trim().length === 0) missing.push("State");
  if (!profile.district || profile.district.trim().length === 0) missing.push("District");
  if (!profile.bio || profile.bio.trim().length < 3) missing.push("About Me");
  if (!profile.phoneNumber || profile.phoneNumber.trim().length < 5) missing.push("Phone Number");
  if (!profile.learningGoal || profile.learningGoal.trim().length === 0) missing.push("Learning Goal");
  if (!profile.learningStyle || profile.learningStyle.trim().length === 0) missing.push("Learning Style");
  
  return missing;
};

export const generateRegistrationNumber = (profileOrName: any, optionalDob?: string): string => {
  let displayName = '';
  let dob = optionalDob || '';

  if (typeof profileOrName === 'string') {
    displayName = profileOrName;
  } else if (profileOrName && typeof profileOrName === 'object') {
    displayName = profileOrName.displayName || `${profileOrName.firstName || ''} ${profileOrName.lastName || ''}`.trim();
    if (!dob && profileOrName.dob) {
      dob = profileOrName.dob;
    }
  }

  const names = (displayName || 'Student').trim().split(/\s+/).filter(Boolean);
  const firstName = names[0] || 'S';
  const lastName = names.length > 1 ? names[names.length - 1] : '';

  const firstLetter = firstName.charAt(0).toUpperCase() || 'S';
  const surnameLetter = lastName ? (lastName.charAt(0).toUpperCase() || 'J') : 'J';

  // Format DOB: YYYY-MM-DD -> DDMMYYYY
  let dobString = '20070615';
  if (dob) {
    const cleanDob = dob.replace(/[^0-9]/g, '');
    if (dob.includes('-')) {
      const parts = dob.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const month = parts[1];
        const day = parts[2];
        dobString = `${day}${month}${year}`;
      } else {
        dobString = cleanDob || '20070615';
      }
    } else if (cleanDob) {
      dobString = cleanDob;
    }
  } else {
    // Generate 8-digit deterministic or random code
    dobString = `${Math.floor(10000000 + Math.random() * 90000000)}`;
  }

  return `SJ-${firstLetter}${surnameLetter}-${dobString}`.trim();
};

export const calculateGradeFromAge = (dob: string): string => {
  if (!dob) return '';
  
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  // Educational mapping (approximate for most systems)
  if (age < 3) return "Preschool";
  if (age === 3) return "Nursery";
  if (age === 4) return "LKG";
  if (age === 5) return "UKG";
  if (age === 6) return "1st Grade";
  if (age === 7) return "2nd Grade";
  if (age === 8) return "3rd Grade";
  if (age === 9) return "4th Grade";
  if (age === 10) return "5th Grade";
  if (age === 11) return "6th Grade";
  if (age === 12) return "7th Grade";
  if (age === 13) return "8th Grade";
  if (age === 14) return "9th Grade";
  if (age === 15) return "10th Grade";
  if (age === 16) return "11th Grade";
  if (age === 17) return "12th Grade";
  if (age >= 18 && age <= 21) return "Undergraduate";
  if (age > 21) return "Postgraduate";
  
  return "";
};

export interface ProfileCooldownInfo {
  canUpdate: boolean;
  cooldownDays: number;
  remainingDays: number;
  remainingHours: number;
  remainingMinutes: number;
  nextAvailableDate: Date | null;
  completionPercentage: number;
  isLowCompletion: boolean;
  isPremium: boolean;
}

export const calculateProfileUpdateCooldown = (profile: UserProfile): ProfileCooldownInfo => {
  const isPremium = Boolean(profile.planType && profile.planType !== 'Free');
  const completionPercentage = calculateProfileCompletion(profile);
  
  if (isPremium) {
    return {
      canUpdate: true,
      cooldownDays: 0,
      remainingDays: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      nextAvailableDate: null,
      completionPercentage,
      isLowCompletion: completionPercentage <= 30,
      isPremium: true
    };
  }

  // If never updated yet (or onboarding), allowed
  if (!profile.lastProfileUpdate) {
    return {
      canUpdate: true,
      cooldownDays: completionPercentage <= 30 ? 3 : 7,
      remainingDays: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      nextAvailableDate: null,
      completionPercentage,
      isLowCompletion: completionPercentage <= 30,
      isPremium: false
    };
  }

  // If profile is <= 30% full, 3 days cooldown; otherwise 7 days cooldown
  const isLowCompletion = completionPercentage <= 30;
  const cooldownDays = isLowCompletion ? 3 : 7;
  const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
  const timeSinceLastUpdate = Date.now() - profile.lastProfileUpdate;
  const remainingMs = cooldownMs - timeSinceLastUpdate;

  if (remainingMs <= 0) {
    return {
      canUpdate: true,
      cooldownDays,
      remainingDays: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      nextAvailableDate: null,
      completionPercentage,
      isLowCompletion,
      isPremium: false
    };
  }

  const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  const remainingMinutes = Math.ceil(remainingMs / (60 * 1000));
  const nextAvailableDate = new Date(profile.lastProfileUpdate + cooldownMs);

  return {
    canUpdate: false,
    cooldownDays,
    remainingDays,
    remainingHours,
    remainingMinutes,
    nextAvailableDate,
    completionPercentage,
    isLowCompletion,
    isPremium: false
  };
};
