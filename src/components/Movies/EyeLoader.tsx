import React from "react";

export const EyeLoader: React.FC = () => {
  return (
    <div className="nl-eye-loader-wrap" aria-hidden="true">
      <div className="nl-cinema-orbit-loader" />
    </div>
  );
};

export default EyeLoader;
