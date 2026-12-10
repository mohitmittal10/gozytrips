import React from "react";
import { StitchIcon } from "./logistics-helpers";

interface PdfIconProps {
  size?: number;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const PdfHotelIcon = ({ size = 18, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="hotel" size={size} color={color} className={className} style={style} />
);

export const PdfFlightIcon = ({ size = 18, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="flight" size={size} color={color} className={className} style={style} />
);

export const PdfCabIcon = ({ size = 18, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="directions_car" size={size} color={color} className={className} style={style} />
);

export const PdfBusIcon = ({ size = 18, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="directions_bus" size={size} color={color} className={className} style={style} />
);

export const PdfPhoneIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="phone" size={size} color={color} className={className} style={style} />
);

export const PdfMailIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="mail" size={size} color={color} className={className} style={style} />
);

export const PdfGlobeIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="language" size={size} color={color} className={className} style={style} />
);

export const PdfPinIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="location_on" size={size} color={color} className={className} style={style} />
);

export const PdfUserIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="person" size={size} color={color} className={className} style={style} />
);

export const PdfCalendarIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="calendar_today" size={size} color={color} className={className} style={style} />
);

export const PdfCheckIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="check" size={size} color={color} className={className} style={style} />
);

export const PdfCrossIcon = ({ size = 14, color = "currentColor", className, style }: PdfIconProps) => (
  <StitchIcon name="close" size={size} color={color} className={className} style={style} />
);
