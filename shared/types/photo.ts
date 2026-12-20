export interface PublicPhoto {
  id: string;
  alt: string;
  width: number;
  height: number;
  thumbhash: string;
  variants: { storageKey: string; width: number; height: number }[];
}

export interface ContentPhoto extends PublicPhoto {
  location?: { lat: number; lng: number };
  takenAt?: string;
}

export type PhotoMap = Record<string, ContentPhoto>;
