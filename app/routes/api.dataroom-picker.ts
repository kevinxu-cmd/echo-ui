// Type-only stand-in for the Echo app's resource route of the same name;
// its loader runs on the app's server and is not part of this library.
import type { DataroomFile, DataroomFolder } from "~/components/dataroom/dataroom-data";

export type DataroomPickerData = {
  rootId: string;
  folders: DataroomFolder[];
  files: DataroomFile[];
};
