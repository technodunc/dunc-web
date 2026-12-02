// Types for the Annnimate Feature Dialog (the component ships as JSX).
type Img = { src: string; alt: string };

export default function FeatureDialog(props: {
  className?: string;
  duration?: number;
  ease?: string;
  disable?: string;
  label?: string;
  title?: string;
  tileImage?: Img;
  sheetTitle?: string;
  sheetText?: string;
  actionLabel?: string;
  mediaImages?: Img[];
  stats?: { num: string; label: string }[];
  sheetImage?: Img;
  outro?: string;
}): React.JSX.Element;
