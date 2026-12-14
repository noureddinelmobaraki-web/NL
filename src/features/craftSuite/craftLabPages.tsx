/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight named page wrappers for all 11 NL Craft Suite full-screen labs.
 */

import React from 'react';
import { CraftLabPage } from './CraftLabPage';

export interface CraftSuiteLabRouteProps {
  onClose?: () => void;
}

export const VideoLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="videoLab" onClose={onClose} />
);

export const AudioLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="audioLab" onClose={onClose} />
);

export const DesignLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="designLab" onClose={onClose} />
);

export const MotionLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="motionLab" onClose={onClose} />
);

export const VectorLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="vectorLab" onClose={onClose} />
);

export const PdfLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="pdfLab" onClose={onClose} />
);

export const DeckLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="deckLab" onClose={onClose} />
);

export const SheetLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="sheetLab" onClose={onClose} />
);

export const WordLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="wordLab" onClose={onClose} />
);

export const CadLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="cadLab" onClose={onClose} />
);

export const ThreeDLabPage: React.FC<CraftSuiteLabRouteProps> = ({ onClose }) => (
  <CraftLabPage appId="threeDLab" onClose={onClose} />
);
