import { useState } from "react";
import ResourceEditor from "./resource/ResourceEditor";
import { destinationsResource } from "./resource/destinations";
import { packagesResource } from "./resource/packages";
import { citiesResource, regionsResource } from "./resource/places";

// Each catalog tab is a ResourceEditor driven by a config in ./resource.

export function RegionsCitiesTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  // Region renames show up in the city editor's options and list.
  const [regionVersion, setRegionVersion] = useState(0);
  return (
    <div className="cms-form" style={{ gap: 24 }}>
      <ResourceEditor
        config={regionsResource}
        onSaved={(msg) => {
          onSaved(msg);
          setRegionVersion((v) => v + 1);
        }}
      />
      <ResourceEditor
        config={citiesResource}
        onSaved={onSaved}
        reloadSignal={regionVersion}
      />
    </div>
  );
}

export function DestinationsTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  return <ResourceEditor config={destinationsResource} onSaved={onSaved} />;
}

export function PackagesTab({ onSaved }: { onSaved: (msg: string) => void }) {
  return <ResourceEditor config={packagesResource} onSaved={onSaved} />;
}
