import type { BusinessProfile, BusinessParty } from './types';

import { createDraftStorage } from '@/lib/draft-storage';

const storage = createDraftStorage<BusinessProfile>({
  storageKey: 'persian-tools.business-profiles.v1',
  idPrefix: 'bprof_',
  freeMaxDrafts: Infinity,
  validate: (row): row is BusinessProfile =>
    !!row &&
    typeof row === 'object' &&
    typeof (row as BusinessProfile).name === 'string' &&
    Object.values(row).every((v) => typeof v === 'string'),
});
export const {
  saveDraft: saveProfile,
  loadDrafts: loadProfiles,
  loadDraft: loadProfile,
  deleteDraft: deleteProfile,
  createDraftId: createProfileId,
} = storage;

export function partyToProfile(party: BusinessParty, logoDataUrl?: string): BusinessProfile {
  const profile: BusinessProfile = {
    id: createProfileId(),
    name: party.name,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (party.address) {
    profile.address = party.address;
  }
  if (party.phone) {
    profile.phone = party.phone;
  }
  if (party.email) {
    profile.email = party.email;
  }
  if (party.nationalId) {
    profile.nationalId = party.nationalId;
  }
  if (party.registrationNo) {
    profile.registrationNo = party.registrationNo;
  }
  if (party.economicCode) {
    profile.economicCode = party.economicCode;
  }
  if (logoDataUrl) {
    profile.logoDataUrl = logoDataUrl;
  }
  return profile;
}

export function profileToParty(profile: BusinessProfile): BusinessParty {
  const party: BusinessParty = { name: profile.name };
  if (profile.address) {
    party.address = profile.address;
  }
  if (profile.phone) {
    party.phone = profile.phone;
  }
  if (profile.email) {
    party.email = profile.email;
  }
  if (profile.nationalId) {
    party.nationalId = profile.nationalId;
  }
  if (profile.registrationNo) {
    party.registrationNo = profile.registrationNo;
  }
  if (profile.economicCode) {
    party.economicCode = profile.economicCode;
  }
  return party;
}
