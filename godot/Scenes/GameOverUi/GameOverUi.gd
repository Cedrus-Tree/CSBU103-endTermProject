extends Control

@export var record_label: Label
@export var moves_label: Label


func _ready() -> void:
	SignalManager.on_level_completed.connect(_on_level_completed)
	SignalManager.on_new_game.connect(_on_new_game)


func _on_new_game(_level_number_str: String) -> void:
	hide()
	record_label.hide()


func _on_level_completed(_level_number_str: String, moves: int, is_best: bool) -> void:
	show()
	moves_label.text = "%d Moves Taken" % moves
	if is_best:
		record_label.show()
