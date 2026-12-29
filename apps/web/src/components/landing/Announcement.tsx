import React from "react";
import { useContent } from "../../lib/content-store";

export const Announcement: React.FC = () => {
  const { visible, text, linkLabel, linkUrl } = useContent().announcement;
  if (!visible || !text.trim()) return null;
  return (
    <p
      data-section="announcement"
      className="bg-[#0043B3] px-4 py-2.5 text-center text-[15px] font-medium text-white"
    >
      {text}
      {linkUrl && linkLabel ? (
        <a href={linkUrl} className="ml-3 font-bold underline underline-offset-4">
          {linkLabel}
        </a>
      ) : null}
    </p>
  );
};
