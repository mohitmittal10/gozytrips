"use client";

import React from "react";
import dynamic from "next/dynamic";

const VendorEnquiry = dynamic(() => import("@/components/vendor-enquiry"), {
  ssr: false,
  loading: () => (
    <div className="p-8 text-center text-slate-400">
      Loading Vendor Enquiry system...
    </div>
  ),
});

export const EnquiryView = () => {
  return (
    <div className="mt-2">
      <VendorEnquiry />
    </div>
  );
};
