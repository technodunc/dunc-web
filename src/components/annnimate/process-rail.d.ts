// Types for the Annnimate Process Rail (the component ships as JSX).
export type ProcessRailStep = {
  num?: string;
  title: string;
  text: string;
  image?: string;
  alt?: string;
};

export default function ProcessRail(props: {
  className?: string;
  steps?: ProcessRailStep[];
  scrub?: number;
  beadSize?: number;
  sticky?: boolean;
  stagger?: number;
  disable?: string;
}): React.JSX.Element;
