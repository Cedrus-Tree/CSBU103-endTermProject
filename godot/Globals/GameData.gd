extends Node
## Loads level layouts from JSON (autoload: GameData).

const LEVEL_DATA_PATH := "res://Data/level_data.json"

var _level_layouts: Dictionary = {}


func _ready() -> void:
	_load_level_data()


func _load_level_data() -> void:
	var file := FileAccess.open(LEVEL_DATA_PATH, FileAccess.READ)
	if file == null:
		push_error("Could not open %s" % LEVEL_DATA_PATH)
		return
	var data = JSON.parse_string(file.get_as_text())
	if data is Dictionary:
		_level_layouts = data


func get_level_count() -> int:
	return _level_layouts.size()


func has_level(level_name: String) -> bool:
	return _level_layouts.has(level_name)


## Returns the tiles for a layer key ("Floor", "Walls", "Targets", "TargetBoxes", "Boxes")
## as an Array of Vector2i.
func get_level_tiles(level_name: String, layer_key: String) -> Array[Vector2i]:
	var result: Array[Vector2i] = []
	var layout: Dictionary = _level_layouts.get(level_name, {})
	var tiles: Dictionary = layout.get("tiles", {})
	var list = tiles.get(layer_key, [])
	if list == null:
		return result
	for t in list:
		result.append(Vector2i(int(t["x"]), int(t["y"])))
	return result


func get_player_start(level_name: String) -> Vector2i:
	var layout: Dictionary = _level_layouts.get(level_name, {})
	var ps: Dictionary = layout.get("player_start", {"x": 0, "y": 0})
	return Vector2i(int(ps["x"]), int(ps["y"]))
