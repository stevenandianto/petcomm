import type * as React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = the one main action per screen; secondary = outlined; ghost = text-only; danger = destructive. Default primary. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** md = 48px tall (default, mobile); sm = 36px (inside cards). */
  size?: 'md' | 'sm';
  /** Full width. */
  block?: boolean;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Selected state; sets aria-pressed. */
  selected?: boolean;
}
export declare function Chip(props: ChipProps): React.ReactElement;

export interface StatusBadgeProps {
  /** success = valid/ready, warning = due soon/pending, danger = expired/failed, progress = in progress, neutral = info. */
  tone?: 'success' | 'warning' | 'danger' | 'progress' | 'neutral';
  children?: React.ReactNode;
  className?: string;
}
export declare function StatusBadge(props: StatusBadgeProps): React.ReactElement;

export interface BookingCardProps {
  /** Partner name, e.g. "Pawfect Grooming Kemang". */
  partner: string;
  /** Service package, e.g. "Grooming · Paket Lengkap". */
  service: string;
  /** Pet name. */
  pet: string;
  /** "12 Des 2026". */
  date: string;
  /** "14.00". */
  time: string;
  /** Booking lifecycle state; label and colour are fixed per state. */
  status: 'unpaid' | 'checkin' | 'inprogress' | 'ready' | 'done';
  /** Number (formatted as Rp) or a preformatted string. */
  price?: number | string;
  /** Optional action, usually a <Button size="sm">. */
  action?: React.ReactNode;
  className?: string;
}
export declare function BookingCard(props: BookingCardProps): React.ReactElement;

export interface TimeSlot { time: string; available: boolean }
export interface TimeSlotPickerProps {
  slots: TimeSlot[];
  /** Controlled selected time. */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (time: string) => void;
  /** Visible heading and accessible name. */
  label?: string;
  className?: string;
}
export declare function TimeSlotPicker(props: TimeSlotPickerProps): React.ReactElement;

export interface Vaccine { name: string; until: string; status: 'valid' | 'due' | 'expired' }
export interface PetPassportCardProps {
  name: string;
  species?: string;
  breed?: string;
  /** "4,2 kg". */
  weight?: string;
  vaccines: Vaccine[];
  allergies?: string;
  className?: string;
}
export declare function PetPassportCard(props: PetPassportCardProps): React.ReactElement;

export interface ProductTileProps {
  name: string;
  /** Selling partner. */
  partner: string;
  price: number | string;
  /** Product photo URL; a placeholder shows when absent. */
  image?: string;
  /** Show the "Ambil Sekalian Grooming" badge. */
  pickupWithGrooming?: boolean;
  onAdd?: () => void;
  /** Opens the product detail page. When set, the photo and the name become buttons. */
  onOpen?: () => void;
  className?: string;
}
export declare function ProductTile(props: ProductTileProps): React.ReactElement;

export type TabId = 'home' | 'services' | 'marketplace' | 'passport';
export interface BottomTabBarProps {
  active?: TabId;
  defaultActive?: TabId;
  onChange?: (tab: TabId) => void;
  /** Small counts, e.g. { marketplace: 2 } for cart items. */
  badges?: Partial<Record<TabId, number>>;
  className?: string;
}
export declare function BottomTabBar(props: BottomTabBarProps): React.ReactElement;

export declare function formatRupiah(n: number | string): string;

declare global {
  interface Window {
    PetCommerce: {
      Button: typeof Button; Chip: typeof Chip; StatusBadge: typeof StatusBadge; BookingCard: typeof BookingCard;
      TimeSlotPicker: typeof TimeSlotPicker; PetPassportCard: typeof PetPassportCard; ProductTile: typeof ProductTile;
      BottomTabBar: typeof BottomTabBar; formatRupiah: typeof formatRupiah;
    };
  }
}
