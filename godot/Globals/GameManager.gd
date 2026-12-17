extends Node
## Scene switching (autoload: GameManager).

var _level_scene: PackedScene = load("res://Scenes/Level/Level.tscn")
var _main_scene: PackedScene = load("res://Scenes/Main/Main.tscn")

var selected_level: String = "1"


func _ready() -> void:
	SignalManager.on_level_selected.connect(_on_level_selected)


func _on_level_selected(level_number_str: String) -> void:
	selected_level = level_number_str
	get_tree().change_scene_to_packed(_level_scene)


func load_main_scene() -> void:
	get_tree().change_scene_to_packed(_main_scene)
