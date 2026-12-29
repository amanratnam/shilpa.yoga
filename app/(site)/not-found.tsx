import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageRun } from "@/components/journey/StageRun";
import { Pill } from "@/components/journey/Pill";

export default function NotFound() {
  return (
    <JourneyStage opening="lost">
      <StageRun
        flow="lost"
        screens={1.01}
        first
        hud={false}
        label="Page not found"
        chapters={[
          {
            big: true,
            tone: "cream",
            eyebrow: "404",
            title: "this page *wandered off the mat*",
            text: "The page you're looking for doesn't exist or has moved. Rest here a moment, then let's get you back to your practice.",
            children: (
              <div className="flex flex-wrap gap-3">
                <Pill href="/">Back home</Pill>
                <Pill href="/classes" look="line">See classes</Pill>
              </div>
            ),
          },
        ]}
      />
    </JourneyStage>
  );
}
