import Time "mo:core/Time";
import Int "mo:core/Int";
import Array "mo:core/Array";
import List "mo:core/List";
import Order "mo:core/Order";

actor {
  type CommandEntry = {
    text : Text;
    timestamp : Time.Time;
  };

  module CommandEntry {
    public func compare(entry1 : CommandEntry, entry2 : CommandEntry) : Order.Order {
      Int.compare(entry1.timestamp, entry2.timestamp);
    };
  };

  let commandList = List.empty<CommandEntry>();

  public shared ({ caller }) func addCommand(text : Text, timestamp : Time.Time) : async () {
    let entry : CommandEntry = {
      text;
      timestamp;
    };
    commandList.add(entry);
  };

  public query ({ caller }) func getRecentCommands() : async [CommandEntry] {
    let sortedArray = commandList.toArray().sort();
    if (sortedArray.size() > 20) {
      sortedArray.sliceToArray(0, 20);
    } else {
      sortedArray;
    };
  };
};
